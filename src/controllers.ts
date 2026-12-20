import bcrypt from 'bcryptjs';
import {
  Insurance,
  LevelOfCareer,
  Medicine,
  Oncologist,
  OncologistType,
  Patient,
  PatientFolder,
  SafeOncologist,
  SafeSurgeon,
  SafeUser,
  Surgeon,
  SurgeonType,
  toSafeUser,
  User,
  UserRole,
} from './entities.js';
import { medicineDao, patientDao, patientFolderDao, userDao } from './store.js';

export type ActionResult<T = void> =
  | { ok: true; message: string; data?: T }
  | { ok: false; error: string };

const SALT_ROUNDS = 10;

export function getEnumValues<T extends Record<string, string>>(e: T): string[] {
  return Object.values(e);
}

export const userController = {
  async register(
    username: string,
    password: string,
    userRole: UserRole
  ): Promise<ActionResult<SafeUser>> {
    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      return { ok: false, error: 'Username and password are required.' };
    }
    if (!getEnumValues(UserRole).includes(userRole)) {
      return { ok: false, error: 'Please choose a valid role.' };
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
      message: 'New user has been created. You can now log in.',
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
      return { ok: false, error: 'Wrong role for this portal.' };
    }
    return {
      ok: true,
      message: 'Logged in.',
      data: toSafeUser(user),
    };
  },
};

export const adminController = {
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
    return { ok: true, message: 'New Oncologist has been added.', data: safe };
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
    return { ok: true, message: 'New Surgeon has been added.', data: safe };
  },

  listSurgeons(): SafeSurgeon[] {
    return userDao.listSurgeons().map(({ passwordHash: _, ...rest }) => rest);
  },

  listOncologists(): SafeOncologist[] {
    return userDao.listOncologists().map(({ passwordHash: _, ...rest }) => rest);
  },

  listPatientFolders(): Array<PatientFolder & { patientName: string; oncologistName: string }> {
    return patientFolderDao.listAll().map((folder) => {
      const patient = patientDao.getPatient(folder.patientIdCode);
      const oncologist =
        folder.specialistOncologistId !== null
          ? userDao.findOncologistById(folder.specialistOncologistId)
          : null;
      return {
        ...folder,
        patientName: patient ? `${patient.name} ${patient.surname}` : folder.patientIdCode,
        oncologistName: oncologist
          ? `${oncologist.name} ${oncologist.surname} (#${oncologist.id})`
          : 'Unassigned',
      };
    });
  },

  deletePatientFolder(patientFolderId: number): ActionResult {
    if (!Number.isInteger(patientFolderId) || patientFolderId <= 0) {
      return { ok: false, error: 'Invalid patient folder ID.' };
    }
    const deleted = patientFolderDao.delete(patientFolderId);
    if (!deleted) {
      return { ok: false, error: `Patient folder #${patientFolderId} was not found.` };
    }
    return { ok: true, message: `Patient folder #${patientFolderId} deleted.` };
  },
};

export const receptionistController = {
  listPatients(): Array<Patient & { folder: PatientFolder | null; oncologistName: string }> {
    return patientDao.listPatients().map((patient) => {
      const folder =
        patient.patientFolderId !== null ? patientFolderDao.findById(patient.patientFolderId) : null;
      const oncologist =
        folder && folder.specialistOncologistId !== null
          ? userDao.findOncologistById(folder.specialistOncologistId)
          : null;
      return {
        ...patient,
        folder,
        oncologistName: oncologist ? `${oncologist.name} ${oncologist.surname} (#${oncologist.id})` : '—',
      };
    });
  },

  listOncologists(): SafeOncologist[] {
    return adminController.listOncologists();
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
      // Mirrors NationalInsurance.setInsuranceCode(patientID, patientSurname)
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
      message: 'New patient has been added and patient folder has been created.',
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
    const medicine = medicineDao.save({ name: cleanName, pharmCompany: cleanCompany });
    return { ok: true, message: `${medicine.name} has been added to the catalogue.`, data: medicine };
  },

  listMedicines(): Medicine[] {
    return medicineDao.listMedicines();
  },

  listPatientFoldersByOncologist(
    doctorUserId: number
  ): Array<PatientFolder & { patient: Patient | null }> {
    return patientFolderDao.findPatientFoldersByOncologist(doctorUserId).map((folder) => ({
      ...folder,
      patient: patientDao.getPatient(folder.patientIdCode),
    }));
  },

  addTestsAndAnamnesisToPatientFolder(params: {
    doctorUserId: number;
    patientIdCode: string;
    anamnesisInformation: string;
    outsideTestsRaw: string;
  }): ActionResult<PatientFolder> {
    const patient = patientDao.getPatient(params.patientIdCode.trim());
    if (!patient || patient.patientFolderId === null) {
      return { ok: false, error: 'Patient folder not found.' };
    }
    const folder = patientFolderDao.findById(patient.patientFolderId);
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
    return { ok: true, message: 'Tests and anamnesis added successfully.', data: updated };
  },
};
