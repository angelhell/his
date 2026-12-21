import bcrypt from 'bcryptjs';
import {
  Appointment,
  AppointmentStatus,
  AppointmentType,
  Insurance,
  LevelOfCareer,
  Medicine,
  Oncologist,
  OncologistType,
  Patient,
  PatientFolder,
  Prescription,
  PrescriptionStatus,
  SafeOncologist,
  SafeSurgeon,
  SafeUser,
  Surgeon,
  SurgeonType,
  toSafeUser,
  User,
  UserRole,
} from './entities.js';
import {
  appointmentDao,
  medicineDao,
  patientDao,
  patientFolderDao,
  prescriptionDao,
  userDao,
} from './store.js';

export type ActionResult<T = void> =
  | { ok: true; message: string; data?: T }
  | { ok: false; error: string };

export interface EnrichedPrescription extends Prescription {
  medicineName: string;
  pharmCompany: string;
  prescribedByName: string;
  patientName: string;
  patientIdCode: string;
}

export interface EnrichedAppointment extends Appointment {
  patientName: string;
  patientIdCode: string;
  doctorName: string;
  folderId: number;
}

export interface EnrichedPatientFolder extends PatientFolder {
  patient: Patient | null;
  patientName: string;
  oncologistName: string;
  activePrescriptionCount: number;
  prescriptionCount: number;
  appointmentCount: number;
  upcomingAppointmentCount: number;
  nextAppointment: { date: string; time: string; type: AppointmentType } | null;
}

const SALT_ROUNDS = 10;

export function getEnumValues<T extends Record<string, string>>(e: T): string[] {
  return Object.values(e);
}

function getDoctorLabel(doctorId: number): string {
  const doctor = userDao.findById(doctorId);
  if (doctor && 'name' in doctor && 'surname' in doctor) {
    return `Dr. ${(doctor as Oncologist | Surgeon).name} ${(doctor as Oncologist | Surgeon).surname}`;
  }
  return doctor ? doctor.username : 'Unknown';
}

function compareAppointmentsAsc(a: Appointment, b: Appointment): number {
  const keyA = `${a.scheduledDate}T${a.scheduledTime}`;
  const keyB = `${b.scheduledDate}T${b.scheduledTime}`;
  return keyA.localeCompare(keyB);
}

function compareAppointmentsDesc(a: Appointment, b: Appointment): number {
  return compareAppointmentsAsc(b, a);
}

function hasScheduleConflict(
  doctorId: number,
  scheduledDate: string,
  scheduledTime: string,
  excludeAppointmentId?: number
): boolean {
  return appointmentDao.findByDoctorId(doctorId).some(
    (appt) =>
      appt.id !== excludeAppointmentId &&
      appt.status === AppointmentStatus.SCHEDULED &&
      appt.scheduledDate === scheduledDate &&
      appt.scheduledTime === scheduledTime
  );
}

function isValidDateString(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isValidTimeString(value: string): boolean {
  return /^\d{2}:\d{2}$/.test(value);
}

function enrichPrescription(rx: Prescription): EnrichedPrescription {
  const medicine = medicineDao.findById(rx.medicineId);
  const folder = patientFolderDao.findById(rx.patientFolderId);
  const patient = folder ? patientDao.getPatient(folder.patientIdCode) : null;

  return {
    ...rx,
    medicineName: medicine ? medicine.name : `Medicine #${rx.medicineId}`,
    pharmCompany: medicine ? medicine.pharmCompany : '—',
    prescribedByName: getDoctorLabel(rx.prescribedByDoctorId),
    patientName: patient ? `${patient.name} ${patient.surname}` : 'Unknown',
    patientIdCode: patient ? patient.idCode : folder?.patientIdCode ?? '—',
  };
}

function enrichAppointment(appt: Appointment): EnrichedAppointment {
  const folder = patientFolderDao.findById(appt.patientFolderId);
  const patient = folder ? patientDao.getPatient(folder.patientIdCode) : null;
  return {
    ...appt,
    patientName: patient ? `${patient.name} ${patient.surname}` : folder?.patientIdCode ?? 'Unknown',
    patientIdCode: patient ? patient.idCode : folder?.patientIdCode ?? '—',
    doctorName: getDoctorLabel(appt.doctorId),
    folderId: appt.patientFolderId,
  };
}

function enrichFolder(folder: PatientFolder): EnrichedPatientFolder {
  const patient = patientDao.getPatient(folder.patientIdCode);
  const oncologist =
    folder.specialistOncologistId !== null
      ? userDao.findOncologistById(folder.specialistOncologistId)
      : null;
  const rxs = prescriptionDao.findByFolderId(folder.id);
  const appts = appointmentDao.findByFolderId(folder.id);
  const upcoming = appts
    .filter((a) => a.status === AppointmentStatus.SCHEDULED)
    .sort(compareAppointmentsAsc);

  return {
    ...folder,
    patient,
    patientName: patient ? `${patient.name} ${patient.surname}` : folder.patientIdCode,
    oncologistName: oncologist
      ? `Dr. ${oncologist.name} ${oncologist.surname}`
      : 'Unassigned',
    activePrescriptionCount: rxs.filter((r) => r.status === PrescriptionStatus.ACTIVE).length,
    prescriptionCount: rxs.length,
    appointmentCount: appts.length,
    upcomingAppointmentCount: upcoming.length,
    nextAppointment: upcoming.length
      ? {
          date: upcoming[0].scheduledDate,
          time: upcoming[0].scheduledTime,
          type: upcoming[0].type,
        }
      : null,
  };
}

function reassignFolderAndScheduledVisits(folder: PatientFolder, newOncologistId: number): number {
  const previousId = folder.specialistOncologistId;
  patientFolderDao.save({
    ...folder,
    specialistOncologistId: newOncologistId,
  });
  if (previousId === newOncologistId) return 0;

  let movedAppointments = 0;
  for (const appt of appointmentDao.findByFolderId(folder.id)) {
    if (appt.status === AppointmentStatus.SCHEDULED && appt.doctorId === previousId) {
      appointmentDao.save({
        ...appt,
        doctorId: newOncologistId,
      });
      movedAppointments++;
    }
  }
  return movedAppointments;
}

export const userController = {
  async register(
    username: string,
    password: string,
    userRole: UserRole,
    options?: { allowAdmin?: boolean }
  ): Promise<ActionResult<SafeUser>> {
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      return { ok: false, error: 'Username and password are required.' };
    }
    if (password.length < 6) {
      return { ok: false, error: 'Password must be at least 6 characters.' };
    }
    if (!getEnumValues(UserRole).includes(userRole)) {
      return { ok: false, error: 'Please choose a valid role.' };
    }
    if (userRole === UserRole.ROLE_ADMIN && !options?.allowAdmin) {
      return {
        ok: false,
        error: 'Admin accounts can only be created by an existing administrator.',
      };
    }
    if (userDao.findByUsername(cleanUser)) {
      return { ok: false, error: 'Username is already taken.' };
    }
    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const user: User = {
      id: 0,
      username: cleanUser,
      passwordHash,
      userRole,
    };
    const saved = userDao.save(user);
    if (!saved) {
      return { ok: false, error: 'Could not register user.' };
    }
    return {
      ok: true,
      message: 'Account created. You can now log in.',
      data: toSafeUser(user),
    };
  },

  async login(
    username: string,
    password: string,
    expectedRole?: UserRole
  ): Promise<ActionResult<SafeUser>> {
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      return { ok: false, error: 'Username and password are required.' };
    }
    const user = userDao.findByUsername(cleanUser);
    if (!user) {
      return { ok: false, error: 'Wrong username or password.' };
    }
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return { ok: false, error: 'Wrong username or password.' };
    }
    if (expectedRole && user.userRole !== expectedRole) {
      return { ok: false, error: 'This account does not match the selected role.' };
    }
    return {
      ok: true,
      message: 'Logged in.',
      data: toSafeUser(user),
    };
  },
};

export const adminController = {
  async createStaffAccount(params: {
    username: string;
    password: string;
    userRole: UserRole;
  }): Promise<ActionResult<SafeUser>> {
    return userController.register(params.username, params.password, params.userRole, {
      allowAdmin: true,
    });
  },

  async addNewOncologist(params: {
    username: string;
    password: string;
    name: string;
    surname: string;
    profId: string;
    oncologistType: OncologistType;
    levelOfCareer: LevelOfCareer;
  }): Promise<ActionResult<SafeOncologist>> {
    const username = params.username.trim();
    const name = params.name.trim();
    const surname = params.surname.trim();
    const profId = params.profId.trim();

    if (!username || !params.password || !name || !surname || !profId) {
      return { ok: false, error: 'All oncologist fields are required.' };
    }
    if (params.password.length < 6) {
      return { ok: false, error: 'Password must be at least 6 characters.' };
    }
    if (!getEnumValues(OncologistType).includes(params.oncologistType)) {
      return { ok: false, error: 'Invalid oncologist type.' };
    }
    if (!getEnumValues(LevelOfCareer).includes(params.levelOfCareer)) {
      return { ok: false, error: 'Invalid level of career.' };
    }
    if (userDao.findByUsername(username)) {
      return { ok: false, error: 'Username is already taken.' };
    }

    const passwordHash = await bcrypt.hash(params.password, SALT_ROUNDS);
    const oncologist: Oncologist = {
      id: 0,
      username,
      passwordHash,
      userRole: UserRole.ROLE_DOCTOR,
      doctorKind: 'ONCOLOGIST',
      name,
      surname,
      profId,
      oncologistType: params.oncologistType,
      levelOfCareer: params.levelOfCareer,
    };

    if (!userDao.save(oncologist)) {
      return { ok: false, error: 'Could not save oncologist.' };
    }
    const { passwordHash: _, ...safe } = oncologist;
    return { ok: true, message: `Oncologist Dr. ${name} ${surname} added.`, data: safe };
  },

  async addNewSurgeon(params: {
    username: string;
    password: string;
    name: string;
    surname: string;
    profId: string;
    surgeonType: SurgeonType;
  }): Promise<ActionResult<SafeSurgeon>> {
    const username = params.username.trim();
    const name = params.name.trim();
    const surname = params.surname.trim();
    const profId = params.profId.trim();

    if (!username || !params.password || !name || !surname || !profId) {
      return { ok: false, error: 'All surgeon fields are required.' };
    }
    if (params.password.length < 6) {
      return { ok: false, error: 'Password must be at least 6 characters.' };
    }
    if (!getEnumValues(SurgeonType).includes(params.surgeonType)) {
      return { ok: false, error: 'Invalid surgeon type.' };
    }
    if (userDao.findByUsername(username)) {
      return { ok: false, error: 'Username is already taken.' };
    }

    const passwordHash = await bcrypt.hash(params.password, SALT_ROUNDS);
    const surgeon: Surgeon = {
      id: 0,
      username,
      passwordHash,
      userRole: UserRole.ROLE_DOCTOR,
      doctorKind: 'SURGEON',
      name,
      surname,
      profId,
      surgeonType: params.surgeonType,
    };

    if (!userDao.save(surgeon)) {
      return { ok: false, error: 'Could not save surgeon.' };
    }
    const { passwordHash: _, ...safe } = surgeon;
    return { ok: true, message: `Surgeon Dr. ${name} ${surname} added.`, data: safe };
  },

  listUsers(): Array<SafeUser & { displayName: string }> {
    return userDao.listAll().map((u) => {
      const safe = toSafeUser(u);
      const displayName =
        'name' in u && 'surname' in u
          ? `Dr. ${(u as Oncologist | Surgeon).name} ${(u as Oncologist | Surgeon).surname}`
          : u.username;
      return { ...safe, displayName };
    });
  },

  listSurgeons(): SafeSurgeon[] {
    return userDao.listSurgeons().map(({ passwordHash: _, ...rest }) => rest);
  },

  listOncologists(): SafeOncologist[] {
    return userDao.listOncologists().map(({ passwordHash: _, ...rest }) => rest);
  },

  listPatientFolders(): EnrichedPatientFolder[] {
    return patientFolderDao.listAll().map(enrichFolder);
  },

  reassignFolderOncologist(folderId: number, oncologistId: number): ActionResult {
    const folder = patientFolderDao.findById(folderId);
    if (!folder) {
      return { ok: false, error: `Patient folder #${folderId} was not found.` };
    }
    const oncologist = userDao.findOncologistById(oncologistId);
    if (!oncologist) {
      return { ok: false, error: 'Please select a valid oncologist.' };
    }
    const moved = reassignFolderAndScheduledVisits(folder, oncologist.id);
    const note = moved > 0 ? ` ${moved} scheduled appointment(s) moved as well.` : '';
    return {
      ok: true,
      message: `Folder #${folderId} assigned to Dr. ${oncologist.name} ${oncologist.surname}.${note}`,
    };
  },

  deletePatientFolder(patientFolderId: number): ActionResult {
    if (!Number.isInteger(patientFolderId) || patientFolderId <= 0) {
      return { ok: false, error: 'Invalid patient folder ID.' };
    }
    const deleted = patientFolderDao.delete(patientFolderId);
    if (!deleted) {
      return { ok: false, error: `Patient folder #${patientFolderId} was not found.` };
    }
    return {
      ok: true,
      message: `Patient folder #${patientFolderId}, linked prescriptions, and appointments removed.`,
    };
  },
};

export const receptionistController = {
  listPatients(): Array<
    Patient & {
      folder: EnrichedPatientFolder | null;
      oncologistName: string;
      activePrescriptionCount: number;
      upcomingAppointmentCount: number;
    }
  > {
    return patientDao.listPatients().map((patient) => {
      const rawFolder =
        patient.patientFolderId !== null ? patientFolderDao.findById(patient.patientFolderId) : null;
      const folder = rawFolder ? enrichFolder(rawFolder) : null;
      return {
        ...patient,
        folder,
        oncologistName: folder ? folder.oncologistName : '—',
        activePrescriptionCount: folder ? folder.activePrescriptionCount : 0,
        upcomingAppointmentCount: folder ? folder.upcomingAppointmentCount : 0,
      };
    });
  },

  getPatientSummary(idCode: string): {
    patient: Patient;
    folder: EnrichedPatientFolder | null;
    prescriptions: EnrichedPrescription[];
    appointments: EnrichedAppointment[];
    oncologists: SafeOncologist[];
  } | null {
    const patient = patientDao.getPatient(idCode);
    if (!patient) return null;
    const rawFolder =
      patient.patientFolderId !== null ? patientFolderDao.findById(patient.patientFolderId) : null;
    const folder = rawFolder ? enrichFolder(rawFolder) : null;
    const prescriptions = rawFolder
      ? prescriptionDao.findByFolderId(rawFolder.id).map(enrichPrescription)
      : [];
    const appointments = rawFolder
      ? appointmentDao
          .findByFolderId(rawFolder.id)
          .sort(compareAppointmentsDesc)
          .map(enrichAppointment)
      : [];
    return {
      patient,
      folder,
      prescriptions,
      appointments,
      oncologists: adminController.listOncologists(),
    };
  },

  listOncologists(): SafeOncologist[] {
    return adminController.listOncologists();
  },

  listAppointments(): EnrichedAppointment[] {
    return appointmentDao
      .listAll()
      .sort(compareAppointmentsAsc)
      .map(enrichAppointment);
  },

  countActivePrescriptions(): number {
    return prescriptionDao
      .listAll()
      .filter((rx) => rx.status === PrescriptionStatus.ACTIVE).length;
  },

  countScheduledAppointments(): number {
    return appointmentDao
      .listAll()
      .filter((a) => a.status === AppointmentStatus.SCHEDULED).length;
  },

  openNewPatientFolder(params: {
    patientIdCode: string;
    patientName: string;
    patientSurname: string;
    patientBirthDate: string;
    insuranceType: 'PRIVATE' | 'NATIONAL';
    patientInsuranceCode: string;
    patientInsuranceCompanyName: string;
    patientFirstVisitDate: string;
    oncologistId: number;
  }): ActionResult<{ patient: Patient; folder: PatientFolder }> {
    const idCode = params.patientIdCode.trim();
    const name = params.patientName.trim();
    const surname = params.patientSurname.trim();
    const birthDate = params.patientBirthDate.trim();
    const firstVisitDate = params.patientFirstVisitDate.trim();
    const privateCode = params.patientInsuranceCode.trim();
    const privateCompany = params.patientInsuranceCompanyName.trim();

    if (!idCode || !name || !surname || !birthDate || !firstVisitDate) {
      return { ok: false, error: 'All patient and visit fields are required.' };
    }
    if (patientDao.getPatient(idCode)) {
      return { ok: false, error: `A patient with ID Code "${idCode}" already exists.` };
    }

    const oncologist = userDao.findOncologistById(params.oncologistId);
    if (!oncologist) {
      return {
        ok: false,
        error: 'Please select a valid Oncologist. (An Admin must add an Oncologist first.)',
      };
    }

    let insurance: Insurance;
    if (params.insuranceType === 'PRIVATE' && privateCode && privateCompany) {
      insurance = {
        type: 'PRIVATE',
        insuranceCode: privateCode,
        companyName: privateCompany,
        patientIdCode: idCode,
      };
    } else if (params.insuranceType === 'PRIVATE') {
      return {
        ok: false,
        error: 'Private insurance requires both an Insurance Code and a Company Name.',
      };
    } else {
      insurance = {
        type: 'NATIONAL',
        insuranceCode: surname + idCode,
        patientIdCode: idCode,
      };
    }

    const folder = patientFolderDao.save({
      specialistOncologistId: oncologist.id,
      firstVisitDate,
      patientIdCode: idCode,
      patientAnamnesis: '',
      outsideTestsByCatalogueNumber: [],
    });

    const patient: Patient = {
      idCode,
      name,
      surname,
      birthDate,
      insurance,
      patientFolderId: folder.id,
    };
    patientDao.save(patient);

    return {
      ok: true,
      message: `Patient folder #${folder.id} opened for ${name} ${surname}.`,
      data: { patient, folder },
    };
  },

  updatePatient(params: {
    idCode: string;
    name: string;
    surname: string;
    birthDate: string;
    insuranceType: 'PRIVATE' | 'NATIONAL';
    insuranceCode: string;
    insuranceCompanyName: string;
    firstVisitDate?: string;
    oncologistId?: number;
  }): ActionResult<Patient> {
    const patient = patientDao.getPatient(params.idCode);
    if (!patient) {
      return { ok: false, error: 'Patient not found.' };
    }
    const name = params.name.trim();
    const surname = params.surname.trim();
    const birthDate = params.birthDate.trim();
    const privateCode = params.insuranceCode.trim();
    const privateCompany = params.insuranceCompanyName.trim();

    if (!name || !surname || !birthDate) {
      return { ok: false, error: 'First name, surname, and birth date are required.' };
    }

    let insurance: Insurance;
    if (params.insuranceType === 'PRIVATE') {
      if (!privateCode || !privateCompany) {
        return {
          ok: false,
          error: 'Private insurance requires both a Policy Code and an Insurance Company.',
        };
      }
      insurance = {
        type: 'PRIVATE',
        insuranceCode: privateCode,
        companyName: privateCompany,
        patientIdCode: patient.idCode,
      };
    } else {
      insurance = {
        type: 'NATIONAL',
        insuranceCode: surname + patient.idCode,
        patientIdCode: patient.idCode,
      };
    }

    const updatedPatient: Patient = {
      ...patient,
      name,
      surname,
      birthDate,
      insurance,
    };
    patientDao.save(updatedPatient);

    let extra = '';
    if (patient.patientFolderId !== null) {
      const folder = patientFolderDao.findById(patient.patientFolderId);
      if (folder) {
        const nextFirstVisit = params.firstVisitDate?.trim() || folder.firstVisitDate;
        let nextFolder: PatientFolder = {
          ...folder,
          firstVisitDate: nextFirstVisit,
        };
        patientFolderDao.save(nextFolder);

        if (params.oncologistId && Number.isInteger(params.oncologistId)) {
          const oncologist = userDao.findOncologistById(params.oncologistId);
          if (!oncologist) {
            return { ok: false, error: 'Please select a valid oncologist to assign.' };
          }
          const moved = reassignFolderAndScheduledVisits(nextFolder, oncologist.id);
          if (folder.specialistOncologistId !== oncologist.id) {
            extra = ` Reassigned to Dr. ${oncologist.name} ${oncologist.surname}`;
            if (moved > 0) extra += ` (${moved} scheduled visit(s) moved)`;
            extra += '.';
          }
        }
      }
    }

    return {
      ok: true,
      message: `Updated record for ${name} ${surname}.${extra}`,
      data: updatedPatient,
    };
  },

  createAppointment(params: {
    createdByUserId: number;
    folderId: number;
    scheduledDate: string;
    scheduledTime: string;
    type: AppointmentType;
    reason: string;
    visitNotes?: string;
    status?: AppointmentStatus;
  }): ActionResult<Appointment> {
    const folder = patientFolderDao.findById(params.folderId);
    if (!folder) {
      return { ok: false, error: 'Selected patient folder was not found.' };
    }
    if (folder.specialistOncologistId === null) {
      return { ok: false, error: 'Assign an oncologist to this folder before scheduling a visit.' };
    }
    const scheduledDate = params.scheduledDate.trim();
    const scheduledTime = params.scheduledTime.trim();
    const reason = params.reason.trim();
    if (!isValidDateString(scheduledDate) || !isValidTimeString(scheduledTime)) {
      return { ok: false, error: 'Please provide a valid date and time.' };
    }
    if (!getEnumValues(AppointmentType).includes(params.type)) {
      return { ok: false, error: 'Please choose a valid appointment type.' };
    }
    if (!reason) {
      return { ok: false, error: 'Please enter a short reason for the visit.' };
    }
    const status =
      params.status && getEnumValues(AppointmentStatus).includes(params.status)
        ? params.status
        : AppointmentStatus.SCHEDULED;

    if (
      status === AppointmentStatus.SCHEDULED &&
      hasScheduleConflict(folder.specialistOncologistId, scheduledDate, scheduledTime)
    ) {
      return {
        ok: false,
        error: `${getDoctorLabel(folder.specialistOncologistId)} already has a scheduled visit at ${scheduledDate} ${scheduledTime}.`,
      };
    }

    const appt = appointmentDao.save({
      patientFolderId: folder.id,
      doctorId: folder.specialistOncologistId,
      scheduledDate,
      scheduledTime,
      type: params.type,
      reason,
      visitNotes: (params.visitNotes ?? '').trim(),
      status,
      createdByUserId: params.createdByUserId,
    });

    return {
      ok: true,
      message: `Scheduled ${appt.scheduledDate} at ${appt.scheduledTime} with ${getDoctorLabel(appt.doctorId)}.`,
      data: appt,
    };
  },

  updateAppointmentStatus(appointmentId: number, status: AppointmentStatus): ActionResult<Appointment> {
    const appt = appointmentDao.findById(appointmentId);
    if (!appt) {
      return { ok: false, error: 'Appointment not found.' };
    }
    if (!getEnumValues(AppointmentStatus).includes(status)) {
      return { ok: false, error: 'Invalid appointment status.' };
    }
    if (
      status === AppointmentStatus.SCHEDULED &&
      hasScheduleConflict(appt.doctorId, appt.scheduledDate, appt.scheduledTime, appt.id)
    ) {
      return {
        ok: false,
        error: `${getDoctorLabel(appt.doctorId)} already has another scheduled visit at that slot.`,
      };
    }
    const updated = appointmentDao.save({ ...appt, status });
    return {
      ok: true,
      message: `Appointment #${appt.id} updated to ${status.toLowerCase().replace('_', ' ')}.`,
      data: updated,
    };
  },

  rescheduleAppointment(params: {
    appointmentId: number;
    scheduledDate: string;
    scheduledTime: string;
  }): ActionResult<Appointment> {
    const appt = appointmentDao.findById(params.appointmentId);
    if (!appt) {
      return { ok: false, error: 'Appointment not found.' };
    }
    const scheduledDate = params.scheduledDate.trim();
    const scheduledTime = params.scheduledTime.trim();
    if (!isValidDateString(scheduledDate) || !isValidTimeString(scheduledTime)) {
      return { ok: false, error: 'Please provide a valid date and time.' };
    }
    if (hasScheduleConflict(appt.doctorId, scheduledDate, scheduledTime, appt.id)) {
      return {
        ok: false,
        error: `${getDoctorLabel(appt.doctorId)} already has a scheduled visit at ${scheduledDate} ${scheduledTime}.`,
      };
    }
    const updated = appointmentDao.save({
      ...appt,
      scheduledDate,
      scheduledTime,
      status: AppointmentStatus.SCHEDULED,
    });
    return {
      ok: true,
      message: `Rescheduled appointment #${appt.id} to ${scheduledDate} at ${scheduledTime}.`,
      data: updated,
    };
  },

  deleteAppointment(appointmentId: number): ActionResult {
    const appt = appointmentDao.findById(appointmentId);
    if (!appt) {
      return { ok: false, error: 'Appointment not found.' };
    }
    appointmentDao.delete(appointmentId);
    return { ok: true, message: `Appointment #${appointmentId} removed.` };
  },
};

export const doctorController = {
  addMedicineToCatalogue(name: string, pharmCompany: string): ActionResult<Medicine> {
    const cleanName = name.trim();
    const cleanCompany = pharmCompany.trim();
    if (!cleanName || !cleanCompany) {
      return { ok: false, error: 'Medicine name and pharmaceutical company are required.' };
    }
    const existing = medicineDao
      .listMedicines()
      .find(
        (m) =>
          m.name.toLowerCase() === cleanName.toLowerCase() &&
          m.pharmCompany.toLowerCase() === cleanCompany.toLowerCase()
      );
    if (existing) {
      return { ok: false, error: `${cleanName} from ${cleanCompany} is already in the catalogue.` };
    }
    const medicine = medicineDao.save({ name: cleanName, pharmCompany: cleanCompany });
    return {
      ok: true,
      message: `${medicine.name} has been added to the catalogue.`,
      data: medicine,
    };
  },

  listMedicines(): Medicine[] {
    return medicineDao.listMedicines();
  },

  listPatientFoldersByOncologist(doctorUserId: number): EnrichedPatientFolder[] {
    return patientFolderDao.findPatientFoldersByOncologist(doctorUserId).map(enrichFolder);
  },

  getPatientFolderDetail(
    doctorUserId: number,
    folderId: number
  ): {
    folder: EnrichedPatientFolder;
    prescriptions: EnrichedPrescription[];
    appointments: EnrichedAppointment[];
  } | null {
    const raw = patientFolderDao.findById(folderId);
    if (!raw || raw.specialistOncologistId !== doctorUserId) return null;
    const prescriptions = prescriptionDao
      .findByFolderId(raw.id)
      .map(enrichPrescription)
      .sort((a, b) => b.id - a.id);
    const appointments = appointmentDao
      .findByFolderId(raw.id)
      .sort(compareAppointmentsDesc)
      .map(enrichAppointment);
    return {
      folder: enrichFolder(raw),
      prescriptions,
      appointments,
    };
  },

  listPrescriptionsForDoctor(doctorUserId: number): EnrichedPrescription[] {
    const folderIds = new Set(
      patientFolderDao.findPatientFoldersByOncologist(doctorUserId).map((f) => f.id)
    );
    return prescriptionDao
      .listAll()
      .filter((rx) => folderIds.has(rx.patientFolderId) || rx.prescribedByDoctorId === doctorUserId)
      .map(enrichPrescription)
      .sort((a, b) => b.id - a.id);
  },

  listAppointmentsForDoctor(doctorUserId: number): EnrichedAppointment[] {
    const folderIds = new Set(
      patientFolderDao.findPatientFoldersByOncologist(doctorUserId).map((f) => f.id)
    );
    return appointmentDao
      .listAll()
      .filter((a) => folderIds.has(a.patientFolderId) || a.doctorId === doctorUserId)
      .sort(compareAppointmentsAsc)
      .map(enrichAppointment);
  },

  createAppointment(params: {
    doctorUserId: number;
    folderId: number;
    scheduledDate: string;
    scheduledTime: string;
    type: AppointmentType;
    reason: string;
    visitNotes?: string;
    status?: AppointmentStatus;
  }): ActionResult<Appointment> {
    const folder = patientFolderDao.findById(params.folderId);
    if (!folder || folder.specialistOncologistId !== params.doctorUserId) {
      return { ok: false, error: 'You can only schedule visits for your assigned patient folders.' };
    }
    return receptionistController.createAppointment({
      createdByUserId: params.doctorUserId,
      folderId: params.folderId,
      scheduledDate: params.scheduledDate,
      scheduledTime: params.scheduledTime,
      type: params.type,
      reason: params.reason,
      visitNotes: params.visitNotes,
      status: params.status,
    });
  },

  updateAppointmentDetails(params: {
    doctorUserId: number;
    appointmentId: number;
    status: AppointmentStatus;
    visitNotes: string;
  }): ActionResult<Appointment> {
    const appt = appointmentDao.findById(params.appointmentId);
    if (!appt) {
      return { ok: false, error: 'Appointment not found.' };
    }
    const folder = patientFolderDao.findById(appt.patientFolderId);
    if (appt.doctorId !== params.doctorUserId && folder?.specialistOncologistId !== params.doctorUserId) {
      return { ok: false, error: 'You are not authorized to update this visit.' };
    }
    if (!getEnumValues(AppointmentStatus).includes(params.status)) {
      return { ok: false, error: 'Invalid appointment status.' };
    }
    if (
      params.status === AppointmentStatus.SCHEDULED &&
      hasScheduleConflict(appt.doctorId, appt.scheduledDate, appt.scheduledTime, appt.id)
    ) {
      return {
        ok: false,
        error: 'You already have another scheduled appointment at that date and time.',
      };
    }
    const updated = appointmentDao.save({
      ...appt,
      status: params.status,
      visitNotes: params.visitNotes.trim(),
    });
    return { ok: true, message: `Visit #${appt.id} updated.`, data: updated };
  },

  addTestsAndAnamnesisToPatientFolder(params: {
    doctorUserId: number;
    folderId: number;
    anamnesisInformation: string;
    outsideTestsRaw: string;
  }): ActionResult<PatientFolder> {
    const folder = patientFolderDao.findById(params.folderId);
    if (!folder) {
      return { ok: false, error: 'Patient folder not found.' };
    }
    if (folder.specialistOncologistId !== params.doctorUserId) {
      return { ok: false, error: 'You are not assigned to this patient folder.' };
    }
    const outsideTests = params.outsideTestsRaw
      .split(/[\r\n,]+/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s !== '0');

    const updated = patientFolderDao.save({
      ...folder,
      patientAnamnesis: params.anamnesisInformation.trim(),
      outsideTestsByCatalogueNumber: outsideTests,
    });
    return { ok: true, message: 'Clinical notes and outside tests saved.', data: updated };
  },

  createPrescription(params: {
    doctorUserId: number;
    folderId: number;
    medicineId: number;
    dosage: string;
    frequency: string;
    duration: string;
    notes: string;
    prescribedAt?: string;
    status?: PrescriptionStatus;
  }): ActionResult<Prescription> {
    const folder = patientFolderDao.findById(params.folderId);
    if (!folder) {
      return { ok: false, error: 'Patient folder not found.' };
    }
    if (folder.specialistOncologistId !== params.doctorUserId) {
      return { ok: false, error: 'You can only prescribe for your assigned patient folders.' };
    }
    const medicine = medicineDao.findById(params.medicineId);
    if (!medicine) {
      return { ok: false, error: 'Please select a valid medicine from the catalogue.' };
    }
    const dosage = params.dosage.trim();
    const frequency = params.frequency.trim();
    const duration = params.duration.trim();
    if (!dosage || !frequency || !duration) {
      return { ok: false, error: 'Dosage, frequency, and duration are required.' };
    }
    const status =
      params.status && getEnumValues(PrescriptionStatus).includes(params.status)
        ? params.status
        : PrescriptionStatus.ACTIVE;

    const prescribedAt = params.prescribedAt?.trim() || new Date().toISOString().slice(0, 10);
    const rx = prescriptionDao.save({
      patientFolderId: folder.id,
      medicineId: medicine.id,
      prescribedByDoctorId: params.doctorUserId,
      dosage,
      frequency,
      duration,
      notes: params.notes.trim(),
      status,
      prescribedAt,
    });
    return {
      ok: true,
      message: `Prescribed ${medicine.name} (${dosage}) to folder #${folder.id}.`,
      data: rx,
    };
  },

  updatePrescriptionStatus(params: {
    doctorUserId: number;
    prescriptionId: number;
    status: PrescriptionStatus;
  }): ActionResult<Prescription> {
    const rx = prescriptionDao.findById(params.prescriptionId);
    if (!rx) {
      return { ok: false, error: 'Prescription not found.' };
    }
    const folder = patientFolderDao.findById(rx.patientFolderId);
    if (!folder || folder.specialistOncologistId !== params.doctorUserId) {
      return { ok: false, error: 'You are not authorized to update this prescription.' };
    }
    if (!getEnumValues(PrescriptionStatus).includes(params.status)) {
      return { ok: false, error: 'Invalid prescription status.' };
    }
    const updated = prescriptionDao.save({
      ...rx,
      status: params.status,
    });
    return {
      ok: true,
      message: `Prescription #${rx.id} marked as ${params.status.toLowerCase()}.`,
      data: updated,
    };
  },

  deletePrescription(params: {
    doctorUserId: number;
    prescriptionId: number;
  }): ActionResult {
    const rx = prescriptionDao.findById(params.prescriptionId);
    if (!rx) {
      return { ok: false, error: 'Prescription not found.' };
    }
    const folder = patientFolderDao.findById(rx.patientFolderId);
    if (!folder || folder.specialistOncologistId !== params.doctorUserId) {
      return { ok: false, error: 'You are not authorized to remove this prescription.' };
    }
    prescriptionDao.delete(rx.id);
    return { ok: true, message: `Prescription #${rx.id} removed.` };
  },
};
