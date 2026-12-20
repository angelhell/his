import {
  isOncologist,
  isSurgeon,
  Medicine,
  Oncologist,
  Patient,
  PatientFolder,
  Surgeon,
  User,
} from './entities.js';

// In-memory replacement for Hibernate / HSQLDB (jdbc:hsqldb:hsql://localhost/hisdb).
// Data persists for the lifetime of the server process.
class InMemoryStore {
  private nextUserId = 1;
  private nextMedicineId = 1;
  private nextPatientFolderId = 1;

  public users = new Map<number, User>();
  public usersByUsername = new Map<string, number>();
  public medicines = new Map<number, Medicine>();
  public patients = new Map<string, Patient>();
  public patientFolders = new Map<number, PatientFolder>();

  public allocateUserId(): number {
    return this.nextUserId++;
  }

  public allocateMedicineId(): number {
    return this.nextMedicineId++;
  }

  public allocatePatientFolderId(): number {
    return this.nextPatientFolderId++;
  }
}

export const store = new InMemoryStore();

export const userDao = {
  save(user: User): boolean {
    const existingId = store.usersByUsername.get(user.username.toLowerCase());
    if (existingId !== undefined && existingId !== user.id) {
      return false;
    }
    if (!user.id || user.id <= 0) {
      user.id = store.allocateUserId();
    }
    store.users.set(user.id, user);
    store.usersByUsername.set(user.username.toLowerCase(), user.id);
    return true;
  },

  findByUsername(username: string): User | null {
    const id = store.usersByUsername.get(username.toLowerCase());
    if (id === undefined) return null;
    return store.users.get(id) ?? null;
  },

  findById(id: number): User | null {
    return store.users.get(id) ?? null;
  },

  findOncologistById(id: number): Oncologist | null {
    const user = store.users.get(id);
    if (!user || !isOncologist(user)) return null;
    return user;
  },

  listOncologists(): Oncologist[] {
    return Array.from(store.users.values()).filter(isOncologist);
  },

  listSurgeons(): Surgeon[] {
    return Array.from(store.users.values()).filter(isSurgeon);
  },
};

export const medicineDao = {
  save(medicine: Omit<Medicine, 'id'> & { id?: number }): Medicine {
    const saved: Medicine = {
      id: medicine.id && medicine.id > 0 ? medicine.id : store.allocateMedicineId(),
      name: medicine.name,
      pharmCompany: medicine.pharmCompany,
    };
    store.medicines.set(saved.id, saved);
    return saved;
  },

  delete(id: number): boolean {
    return store.medicines.delete(id);
  },

  listMedicines(): Medicine[] {
    return Array.from(store.medicines.values());
  },
};

export const patientDao = {
  save(patient: Patient): boolean {
    store.patients.set(patient.idCode, patient);
    return true;
  },

  getPatient(idCode: string): Patient | null {
    return store.patients.get(idCode) ?? null;
  },

  listPatients(): Patient[] {
    return Array.from(store.patients.values());
  },
};

export const patientFolderDao = {
  save(folder: Omit<PatientFolder, 'id'> & { id?: number }): PatientFolder {
    const saved: PatientFolder = {
      ...folder,
      id: folder.id && folder.id > 0 ? folder.id : store.allocatePatientFolderId(),
    };
    store.patientFolders.set(saved.id, saved);
    return saved;
  },

  findById(id: number): PatientFolder | null {
    return store.patientFolders.get(id) ?? null;
  },

  delete(id: number): boolean {
    const folder = store.patientFolders.get(id);
    if (!folder) return false;
    const patient = store.patients.get(folder.patientIdCode);
    if (patient && patient.patientFolderId === id) {
      patient.patientFolderId = null;
      store.patients.set(patient.idCode, patient);
    }
    return store.patientFolders.delete(id);
  },

  listAll(): PatientFolder[] {
    return Array.from(store.patientFolders.values());
  },

  findPatientFoldersByOncologist(oncologistId: number): PatientFolder[] {
    return Array.from(store.patientFolders.values()).filter(
      (folder) => folder.specialistOncologistId === oncologistId
    );
  },
};
