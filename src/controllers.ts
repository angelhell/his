import bcrypt from 'bcryptjs';
import {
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

export interface EnrichedPatientFolder extends PatientFolder {
  patient: Patient | null;
  patientName: string;
  oncologistName: string;
  activePrescriptionCount: number;
  prescriptionCount: number;
}

const SALT_ROUNDS = 10;

export function getEnumValues<T extends Record<string, string>>(e: T): string[] {
  return Object.values(e);
}

function enrichPrescription(rx: Prescription): EnrichedPrescription {
  const medicine = medicineDao.findById(rx.medicineId);
  const doctor = userDao.findById(rx.prescribedByDoctorId);
  const folder = patientFolderDao.findById(rx.patientFolderId);
  const patient = folder ? patientDao.getPatient(folder.patientIdCode) : null;
  const doctorLabel =
    doctor && 'name' in doctor && 'surname' in doctor
      ? `Dr. ${(doctor as Oncologist | Surgeon).name} ${(doctor as Oncologist | Surgeon).surname}`
      : doctor
        ? doctor.username
        : 'Unknown';

  return {
    ...rx,
    medicineName: medicine ? medicine.name : `Medicine #${rx.medicineId}`,
    pharmCompany: medicine ? medicine.pharmCompany : '—',
    prescribedByName: doctorLabel,
    patientName: patient ? `${patient.name} ${patient.surname}` : 'Unknown',
    patientIdCode: patient ? patient.idCode : folder?.patientIdCode ?? '—',
  };
}

function enrichFolder(folder: PatientFolder): EnrichedPatientFolder {
  const patient = patientDao.getPatient(folder.patientIdCode);
  const oncologist =
    folder.specialistOncologistId !== null
      ? userDao.findOncologistById(folder.specialistOncologistId)
      : null;
  const rxs = prescriptionDao.findByFolderId(folder.id);
  return {
    ...folder,
    patient,
    patientName: patient ? `${patient.name} ${patient.surname}` : folder.patientIdCode,
    oncologistName: oncologist
      ? `Dr. ${oncologist.name} ${oncologist.surname}`
      : 'Unassigned',
    activePrescriptionCount: rxs.filter((r) => r.status === PrescriptionStatus.ACTIVE).length,
    prescriptionCount: rxs.length,
  };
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

  deletePatientFolder(patientFolderId: number): ActionResult {
    if (!Number.isInteger(patientFolderId) || patientFolderId <= 0) {
      return { ok: false, error: 'Invalid patient folder ID.' };
    }
    const deleted = patientFolderDao.delete(patientFolderId);
    if (!deleted) {
      return { ok: false, error: `Patient folder #${patientFolderId} was not found.` };
    }
    return { ok: true, message: `Patient folder #${patientFolderId} and linked prescriptions removed.` };
  },
};

export const receptionistController = {
  listPatients(): Array<
    Patient & {
      folder: EnrichedPatientFolder | null;
      oncologistName: string;
      activePrescriptionCount: number;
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
      };
    });
  },

  getPatientSummary(idCode: string): {
    patient: Patient;
    folder: EnrichedPatientFolder | null;
    prescriptions: EnrichedPrescription[];
  } | null {
    const patient = patientDao.getPatient(idCode);
    if (!patient) return null;
    const rawFolder =
      patient.patientFolderId !== null ? patientFolderDao.findById(patient.patientFolderId) : null;
    const folder = rawFolder ? enrichFolder(rawFolder) : null;
    const prescriptions = rawFolder
      ? prescriptionDao.findByFolderId(rawFolder.id).map(enrichPrescription)
      : [];
    return { patient, folder, prescriptions };
  },

  listOncologists(): SafeOncologist[] {
    return adminController.listOncologists();
  },

  countActivePrescriptions(): number {
    return prescriptionDao
      .listAll()
      .filter((rx) => rx.status === PrescriptionStatus.ACTIVE).length;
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
  ): { folder: EnrichedPatientFolder; prescriptions: EnrichedPrescription[] } | null {
    const raw = patientFolderDao.findById(folderId);
    if (!raw || raw.specialistOncologistId !== doctorUserId) return null;
    const prescriptions = prescriptionDao
      .findByFolderId(raw.id)
      .map(enrichPrescription)
      .sort((a, b) => b.id - a.id);
    return {
      folder: enrichFolder(raw),
      prescriptions,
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
