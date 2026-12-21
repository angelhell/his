import {
  AdmissionStatus,
  Appointment,
  AuditLogEntry,
  BedStatus,
  BillingClaim,
  DiagnosticTest,
  DispensingRecord,
  HospitalBed,
  InpatientAdmission,
  isOncologist,
  isSurgeon,
  Medicine,
  Oncologist,
  Patient,
  PatientFolder,
  Prescription,
  Surgeon,
  SurgicalCase,
  User,
} from './entities.js';

// In-memory store persisting for the lifetime of the server process.
class InMemoryStore {
  private nextUserId = 1;
  private nextMedicineId = 1;
  private nextPatientFolderId = 1;
  private nextPrescriptionId = 1;
  private nextAppointmentId = 1;
  private nextSurgicalCaseId = 1;
  private nextDiagnosticTestId = 1;
  private nextBillingClaimId = 1;
  private nextBedId = 1;
  private nextAdmissionId = 1;
  private nextDispenseId = 1;
  private nextAuditLogId = 1;

  public users = new Map<number, User>();
  public usersByUsername = new Map<string, number>();
  public medicines = new Map<number, Medicine>();
  public patients = new Map<string, Patient>();
  public patientFolders = new Map<number, PatientFolder>();
  public prescriptions = new Map<number, Prescription>();
  public appointments = new Map<number, Appointment>();
  public surgicalCases = new Map<number, SurgicalCase>();
  public diagnosticTests = new Map<number, DiagnosticTest>();
  public billingClaims = new Map<number, BillingClaim>();
  public beds = new Map<number, HospitalBed>();
  public admissions = new Map<number, InpatientAdmission>();
  public dispensingRecords = new Map<number, DispensingRecord>();
  public auditLogs: AuditLogEntry[] = [];

  public allocateUserId(): number {
    return this.nextUserId++;
  }

  public allocateMedicineId(): number {
    return this.nextMedicineId++;
  }

  public allocatePatientFolderId(): number {
    return this.nextPatientFolderId++;
  }

  public allocatePrescriptionId(): number {
    return this.nextPrescriptionId++;
  }

  public allocateAppointmentId(): number {
    return this.nextAppointmentId++;
  }

  public allocateSurgicalCaseId(): number {
    return this.nextSurgicalCaseId++;
  }

  public allocateDiagnosticTestId(): number {
    return this.nextDiagnosticTestId++;
  }

  public allocateBillingClaimId(): number {
    return this.nextBillingClaimId++;
  }

  public allocateBedId(): number {
    return this.nextBedId++;
  }

  public allocateAdmissionId(): number {
    return this.nextAdmissionId++;
  }

  public allocateDispenseId(): number {
    return this.nextDispenseId++;
  }

  public allocateAuditLogId(): number {
    return this.nextAuditLogId++;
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

  listAll(): User[] {
    return Array.from(store.users.values());
  },

  findOncologistById(id: number): Oncologist | null {
    const user = store.users.get(id);
    if (!user || !isOncologist(user)) return null;
    return user;
  },

  findSurgeonById(id: number): Surgeon | null {
    const user = store.users.get(id);
    if (!user || !isSurgeon(user)) return null;
    return user;
  },

  delete(id: number): boolean {
    const user = store.users.get(id);
    if (!user) return false;
    store.usersByUsername.delete(user.username.toLowerCase());
    return store.users.delete(id);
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
      sku: medicine.sku,
      stockQty: medicine.stockQty,
      reorderLevel: medicine.reorderLevel,
      unitLabel: medicine.unitLabel,
      lotNumber: medicine.lotNumber,
      expiryDate: medicine.expiryDate,
      contraindications: [...(medicine.contraindications || [])],
    };
    store.medicines.set(saved.id, saved);
    return saved;
  },

  findById(id: number): Medicine | null {
    return store.medicines.get(id) ?? null;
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

export const prescriptionDao = {
  save(prescription: Omit<Prescription, 'id'> & { id?: number }): Prescription {
    const saved: Prescription = {
      ...prescription,
      id: prescription.id && prescription.id > 0 ? prescription.id : store.allocatePrescriptionId(),
    };
    store.prescriptions.set(saved.id, saved);
    return saved;
  },

  findById(id: number): Prescription | null {
    return store.prescriptions.get(id) ?? null;
  },

  delete(id: number): boolean {
    return store.prescriptions.delete(id);
  },

  deleteByFolder(folderId: number): number {
    let count = 0;
    for (const [id, rx] of store.prescriptions.entries()) {
      if (rx.patientFolderId === folderId) {
        store.prescriptions.delete(id);
        count++;
      }
    }
    return count;
  },

  listAll(): Prescription[] {
    return Array.from(store.prescriptions.values());
  },

  findByFolderId(folderId: number): Prescription[] {
    return Array.from(store.prescriptions.values()).filter(
      (rx) => rx.patientFolderId === folderId
    );
  },

  findByDoctorId(doctorId: number): Prescription[] {
    return Array.from(store.prescriptions.values()).filter(
      (rx) => rx.prescribedByDoctorId === doctorId
    );
  },
};

export const appointmentDao = {
  save(appointment: Omit<Appointment, 'id'> & { id?: number }): Appointment {
    const saved: Appointment = {
      ...appointment,
      id: appointment.id && appointment.id > 0 ? appointment.id : store.allocateAppointmentId(),
    };
    store.appointments.set(saved.id, saved);
    return saved;
  },

  findById(id: number): Appointment | null {
    return store.appointments.get(id) ?? null;
  },

  delete(id: number): boolean {
    return store.appointments.delete(id);
  },

  deleteByFolder(folderId: number): number {
    let count = 0;
    for (const [id, appt] of store.appointments.entries()) {
      if (appt.patientFolderId === folderId) {
        store.appointments.delete(id);
        count++;
      }
    }
    return count;
  },

  listAll(): Appointment[] {
    return Array.from(store.appointments.values());
  },

  findByFolderId(folderId: number): Appointment[] {
    return Array.from(store.appointments.values()).filter(
      (appt) => appt.patientFolderId === folderId
    );
  },

  findByDoctorId(doctorId: number): Appointment[] {
    return Array.from(store.appointments.values()).filter(
      (appt) => appt.doctorId === doctorId
    );
  },
};

export const surgicalCaseDao = {
  save(surgicalCase: Omit<SurgicalCase, 'id'> & { id?: number }): SurgicalCase {
    const saved: SurgicalCase = {
      ...surgicalCase,
      id: surgicalCase.id && surgicalCase.id > 0 ? surgicalCase.id : store.allocateSurgicalCaseId(),
    };
    store.surgicalCases.set(saved.id, saved);
    return saved;
  },

  findById(id: number): SurgicalCase | null {
    return store.surgicalCases.get(id) ?? null;
  },

  delete(id: number): boolean {
    return store.surgicalCases.delete(id);
  },

  deleteByFolder(folderId: number): number {
    let count = 0;
    for (const [id, sc] of store.surgicalCases.entries()) {
      if (sc.patientFolderId === folderId) {
        store.surgicalCases.delete(id);
        count++;
      }
    }
    return count;
  },

  listAll(): SurgicalCase[] {
    return Array.from(store.surgicalCases.values());
  },

  findByFolderId(folderId: number): SurgicalCase[] {
    return Array.from(store.surgicalCases.values()).filter(
      (sc) => sc.patientFolderId === folderId
    );
  },

  findBySurgeonId(surgeonId: number): SurgicalCase[] {
    return Array.from(store.surgicalCases.values()).filter(
      (sc) => sc.surgeonId === surgeonId
    );
  },
};

export const diagnosticTestDao = {
  save(test: Omit<DiagnosticTest, 'id'> & { id?: number }): DiagnosticTest {
    const saved: DiagnosticTest = {
      ...test,
      id: test.id && test.id > 0 ? test.id : store.allocateDiagnosticTestId(),
    };
    store.diagnosticTests.set(saved.id, saved);
    return saved;
  },

  findById(id: number): DiagnosticTest | null {
    return store.diagnosticTests.get(id) ?? null;
  },

  delete(id: number): boolean {
    return store.diagnosticTests.delete(id);
  },

  deleteByFolder(folderId: number): number {
    let count = 0;
    for (const [id, t] of store.diagnosticTests.entries()) {
      if (t.patientFolderId === folderId) {
        store.diagnosticTests.delete(id);
        count++;
      }
    }
    return count;
  },

  listAll(): DiagnosticTest[] {
    return Array.from(store.diagnosticTests.values());
  },

  findByFolderId(folderId: number): DiagnosticTest[] {
    return Array.from(store.diagnosticTests.values()).filter(
      (t) => t.patientFolderId === folderId
    );
  },
};

export const billingClaimDao = {
  save(claim: Omit<BillingClaim, 'id'> & { id?: number }): BillingClaim {
    const saved: BillingClaim = {
      ...claim,
      id: claim.id && claim.id > 0 ? claim.id : store.allocateBillingClaimId(),
    };
    store.billingClaims.set(saved.id, saved);
    return saved;
  },

  findById(id: number): BillingClaim | null {
    return store.billingClaims.get(id) ?? null;
  },

  delete(id: number): boolean {
    return store.billingClaims.delete(id);
  },

  deleteByFolder(folderId: number): number {
    let count = 0;
    for (const [id, c] of store.billingClaims.entries()) {
      if (c.patientFolderId === folderId) {
        store.billingClaims.delete(id);
        count++;
      }
    }
    return count;
  },

  listAll(): BillingClaim[] {
    return Array.from(store.billingClaims.values());
  },

  findByFolderId(folderId: number): BillingClaim[] {
    return Array.from(store.billingClaims.values()).filter(
      (c) => c.patientFolderId === folderId
    );
  },
};

export const bedDao = {
  save(bed: Omit<HospitalBed, 'id'> & { id?: number }): HospitalBed {
    const saved: HospitalBed = {
      ...bed,
      id: bed.id && bed.id > 0 ? bed.id : store.allocateBedId(),
    };
    store.beds.set(saved.id, saved);
    return saved;
  },

  findById(id: number): HospitalBed | null {
    return store.beds.get(id) ?? null;
  },

  findByCode(code: string): HospitalBed | null {
    const normalized = code.trim().toLowerCase();
    for (const bed of store.beds.values()) {
      if (bed.bedCode.toLowerCase() === normalized) return bed;
    }
    return null;
  },

  delete(id: number): boolean {
    return store.beds.delete(id);
  },

  listAll(): HospitalBed[] {
    return Array.from(store.beds.values()).sort((a, b) => a.bedCode.localeCompare(b.bedCode));
  },
};

export const admissionDao = {
  save(adm: Omit<InpatientAdmission, 'id'> & { id?: number }): InpatientAdmission {
    const saved: InpatientAdmission = {
      ...adm,
      id: adm.id && adm.id > 0 ? adm.id : store.allocateAdmissionId(),
    };
    store.admissions.set(saved.id, saved);
    return saved;
  },

  findById(id: number): InpatientAdmission | null {
    return store.admissions.get(id) ?? null;
  },

  delete(id: number): boolean {
    return store.admissions.delete(id);
  },

  deleteByFolder(folderId: number): number {
    let count = 0;
    for (const [id, adm] of store.admissions.entries()) {
      if (adm.patientFolderId === folderId) {
        if (adm.status === AdmissionStatus.ADMITTED) {
          const bed = store.beds.get(adm.bedId);
          if (bed && bed.currentAdmissionId === adm.id) {
            store.beds.set(bed.id, {
              ...bed,
              status: BedStatus.CLEANING,
              currentAdmissionId: null,
            });
          }
        }
        store.admissions.delete(id);
        count++;
      }
    }
    return count;
  },

  listAll(): InpatientAdmission[] {
    return Array.from(store.admissions.values());
  },

  findByFolderId(folderId: number): InpatientAdmission[] {
    return Array.from(store.admissions.values()).filter(
      (a) => a.patientFolderId === folderId
    );
  },

  findActiveByFolderId(folderId: number): InpatientAdmission | null {
    for (const adm of store.admissions.values()) {
      if (adm.patientFolderId === folderId && adm.status === AdmissionStatus.ADMITTED) {
        return adm;
      }
    }
    return null;
  },
};

export const dispensingDao = {
  save(record: Omit<DispensingRecord, 'id'> & { id?: number }): DispensingRecord {
    const saved: DispensingRecord = {
      ...record,
      id: record.id && record.id > 0 ? record.id : store.allocateDispenseId(),
    };
    store.dispensingRecords.set(saved.id, saved);
    return saved;
  },

  findById(id: number): DispensingRecord | null {
    return store.dispensingRecords.get(id) ?? null;
  },

  delete(id: number): boolean {
    return store.dispensingRecords.delete(id);
  },

  deleteByFolder(folderId: number): number {
    let count = 0;
    for (const [id, rec] of store.dispensingRecords.entries()) {
      if (rec.patientFolderId === folderId) {
        store.dispensingRecords.delete(id);
        count++;
      }
    }
    return count;
  },

  deleteByPrescription(prescriptionId: number): number {
    let count = 0;
    for (const [id, rec] of store.dispensingRecords.entries()) {
      if (rec.prescriptionId === prescriptionId) {
        store.dispensingRecords.delete(id);
        count++;
      }
    }
    return count;
  },

  listAll(): DispensingRecord[] {
    return Array.from(store.dispensingRecords.values());
  },

  findByPrescriptionId(prescriptionId: number): DispensingRecord[] {
    return Array.from(store.dispensingRecords.values()).filter(
      (r) => r.prescriptionId === prescriptionId
    );
  },
};

const MAX_AUDIT_ENTRIES = 500;

export const auditLogDao = {
  record(entry: Omit<AuditLogEntry, 'id'>): AuditLogEntry {
    const saved: AuditLogEntry = {
      ...entry,
      id: store.allocateAuditLogId(),
    };
    store.auditLogs.push(saved);
    if (store.auditLogs.length > MAX_AUDIT_ENTRIES) {
      store.auditLogs.splice(0, store.auditLogs.length - MAX_AUDIT_ENTRIES);
    }
    return saved;
  },

  listAll(): AuditLogEntry[] {
    return [...store.auditLogs].sort((a, b) => b.timestamp.localeCompare(a.timestamp) || b.id - a.id);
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
    prescriptionDao.deleteByFolder(id);
    appointmentDao.deleteByFolder(id);
    surgicalCaseDao.deleteByFolder(id);
    diagnosticTestDao.deleteByFolder(id);
    billingClaimDao.deleteByFolder(id);
    admissionDao.deleteByFolder(id);
    dispensingDao.deleteByFolder(id);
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
