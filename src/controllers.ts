import bcrypt from 'bcryptjs';
import {
  AdmissionStatus,
  AllergySeverity,
  Appointment,
  AppointmentStatus,
  AppointmentType,
  AuditCategory,
  AuditLogEntry,
  BedStatus,
  BillingCategory,
  BillingClaim,
  ClaimStatus,
  DiagnosticTest,
  DiagnosticTestCategory,
  DiagnosticTestStatus,
  DispensingRecord,
  DispensingStatus,
  HospitalBed,
  InpatientAdmission,
  Insurance,
  LevelOfCareer,
  Medicine,
  Oncologist,
  OncologistType,
  Patient,
  PatientAllergy,
  PatientFolder,
  Prescription,
  PrescriptionStatus,
  RefillStatus,
  SafeOncologist,
  SafeSurgeon,
  SafeUser,
  StockStatus,
  Surgeon,
  SurgeonType,
  SurgicalCase,
  SurgicalCaseStatus,
  toSafeUser,
  User,
  UserRole,
  WardType,
} from './entities.js';
import {
  admissionDao,
  appointmentDao,
  auditLogDao,
  bedDao,
  billingClaimDao,
  diagnosticTestDao,
  dispensingDao,
  medicineDao,
  patientDao,
  patientFolderDao,
  prescriptionDao,
  surgicalCaseDao,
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
  refillsRemaining: number;
}

export interface EnrichedAppointment extends Appointment {
  patientName: string;
  patientIdCode: string;
  doctorName: string;
  folderId: number;
}

export interface EnrichedSurgicalCase extends SurgicalCase {
  patientName: string;
  patientIdCode: string;
  patientBirthDate: string;
  insuranceSummary: string;
  surgeonName: string;
  surgeonType: string;
  referringDoctorName: string;
  folderId: number;
}

export interface EnrichedDiagnosticTest extends DiagnosticTest {
  patientName: string;
  patientIdCode: string;
  orderedByName: string;
  folderId: number;
}

export interface EnrichedBillingClaim extends BillingClaim {
  patientName: string;
  patientIdCode: string;
  patientBirthDate: string;
  insuranceType: 'PRIVATE' | 'NATIONAL' | 'UNKNOWN';
  oncologistName: string;
  amountFormatted: string;
  coveredFormatted: string;
  patientDueFormatted: string;
  folderId: number;
}

export interface BillingSummary {
  totalClaims: number;
  totalBilledCents: number;
  totalCoveredCents: number;
  totalPatientDueCents: number;
  totalCollectedCents: number;
  totalOutstandingCents: number;
  draftCount: number;
  submittedCount: number;
  approvedCount: number;
  paidCount: number;
  deniedCount: number;
}

export interface EnrichedBed extends HospitalBed {
  currentAdmissionNumber: string | null;
  occupantPatientName: string | null;
  occupantPatientIdCode: string | null;
  occupantFolderId: number | null;
}

export interface EnrichedAdmission extends InpatientAdmission {
  patientName: string;
  patientIdCode: string;
  patientBirthDate: string;
  insuranceSummary: string;
  bedCode: string;
  ward: WardType;
  roomNumber: string;
  attendingDoctorName: string;
  folderId: number;
}

export interface InpatientSummary {
  totalBeds: number;
  availableBeds: number;
  occupiedBeds: number;
  cleaningOrMaintBeds: number;
  activeAdmissions: number;
  dischargedCount: number;
}

export interface EnrichedPatientFolder extends PatientFolder {
  patient: Patient | null;
  patientName: string;
  oncologistName: string;
  activePrescriptionCount: number;
  prescriptionCount: number;
  appointmentCount: number;
  upcomingAppointmentCount: number;
  surgicalCaseCount: number;
  openSurgicalCaseCount: number;
  diagnosticTestCount: number;
  pendingTestCount: number;
  flaggedTestCount: number;
  nextAppointment: { date: string; time: string; type: AppointmentType } | null;
  activeAdmissionId: number | null;
  currentBedCode: string | null;
}

export interface AdminUserRow extends SafeUser {
  displayName: string;
  firstName?: string;
  surname?: string;
  profId?: string;
  specialtyRaw?: string;
  levelOfCareerRaw?: string;
  assignedFolderCount: number;
  openCaseCount: number;
}

const SALT_ROUNDS = 10;

const OPEN_SURGICAL_STATUSES = new Set<SurgicalCaseStatus>([
  SurgicalCaseStatus.REFERRED,
  SurgicalCaseStatus.PRE_OP,
  SurgicalCaseStatus.SCHEDULED,
]);

export function getEnumValues<T extends Record<string, string>>(e: T): string[] {
  return Object.values(e);
}

export function formatCurrency(cents: number): string {
  const value = (cents || 0) / 100;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function parseDollarToCents(raw: string): number | null {
  const cleaned = raw.trim().replace(/[$,\s]/g, '');
  if (!cleaned) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const num = Number.parseFloat(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100);
}

function escapeCsvCell(value: unknown): string {
  let str = value === null || value === undefined ? '' : String(value);
  // Mitigate CSV formula injection in spreadsheet apps
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function toCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(','));
  }
  return lines.join('\r\n') + '\r\n';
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

function compareSurgicalCases(a: SurgicalCase, b: SurgicalCase): number {
  const rank = (s: SurgicalCaseStatus) => {
    switch (s) {
      case SurgicalCaseStatus.SCHEDULED: return 0;
      case SurgicalCaseStatus.PRE_OP: return 1;
      case SurgicalCaseStatus.REFERRED: return 2;
      case SurgicalCaseStatus.COMPLETED: return 3;
      case SurgicalCaseStatus.CANCELLED: return 4;
    }
  };
  const rDiff = rank(a.status) - rank(b.status);
  if (rDiff !== 0) return rDiff;
  if (a.scheduledDate && b.scheduledDate) return a.scheduledDate.localeCompare(b.scheduledDate);
  if (a.scheduledDate) return -1;
  if (b.scheduledDate) return 1;
  return b.id - a.id;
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
    refillsRemaining: Math.max(0, (rx.refillsTotal ?? 0) - (rx.refillsUsed ?? 0)),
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

function enrichSurgicalCase(sc: SurgicalCase): EnrichedSurgicalCase {
  const folder = patientFolderDao.findById(sc.patientFolderId);
  const patient = folder ? patientDao.getPatient(folder.patientIdCode) : null;
  const surgeon = userDao.findSurgeonById(sc.surgeonId);
  const insuranceSummary = patient
    ? patient.insurance.type === 'PRIVATE'
      ? `${patient.insurance.companyName} (${patient.insurance.insuranceCode})`
      : `National (${patient.insurance.insuranceCode})`
    : '—';

  return {
    ...sc,
    patientName: patient ? `${patient.name} ${patient.surname}` : folder?.patientIdCode ?? 'Unknown',
    patientIdCode: patient ? patient.idCode : folder?.patientIdCode ?? '—',
    patientBirthDate: patient ? patient.birthDate : '—',
    insuranceSummary,
    surgeonName: surgeon ? `Dr. ${surgeon.name} ${surgeon.surname}` : getDoctorLabel(sc.surgeonId),
    surgeonType: surgeon ? surgeon.surgeonType : '',
    referringDoctorName: getDoctorLabel(sc.referringOncologistId),
    folderId: sc.patientFolderId,
  };
}

function compareDiagnosticTests(a: DiagnosticTest, b: DiagnosticTest): number {
  const rank = (s: DiagnosticTestStatus) => {
    switch (s) {
      case DiagnosticTestStatus.FLAGGED: return 0;
      case DiagnosticTestStatus.PENDING_REVIEW: return 1;
      case DiagnosticTestStatus.ORDERED: return 2;
      case DiagnosticTestStatus.COMPLETED: return 3;
      case DiagnosticTestStatus.CANCELLED: return 4;
    }
  };
  const rDiff = rank(a.status) - rank(b.status);
  if (rDiff !== 0) return rDiff;
  return b.orderedAt.localeCompare(a.orderedAt) || b.id - a.id;
}

function enrichDiagnosticTest(test: DiagnosticTest): EnrichedDiagnosticTest {
  const folder = patientFolderDao.findById(test.patientFolderId);
  const patient = folder ? patientDao.getPatient(folder.patientIdCode) : null;
  return {
    ...test,
    patientName: patient ? `${patient.name} ${patient.surname}` : folder?.patientIdCode ?? 'Unknown',
    patientIdCode: patient ? patient.idCode : folder?.patientIdCode ?? '—',
    orderedByName: getDoctorLabel(test.orderedByDoctorId),
    folderId: test.patientFolderId,
  };
}

function syncFolderOutsideTests(folderId: number): void {
  const folder = patientFolderDao.findById(folderId);
  if (!folder) return;
  const codes = diagnosticTestDao
    .findByFolderId(folderId)
    .map((t) => t.catalogueNumber)
    .filter((c) => c.length > 0);
  patientFolderDao.save({
    ...folder,
    outsideTestsByCatalogueNumber: Array.from(new Set(codes)),
  });
}

function enrichFolder(folder: PatientFolder): EnrichedPatientFolder {
  const patient = patientDao.getPatient(folder.patientIdCode);
  const oncologist =
    folder.specialistOncologistId !== null
      ? userDao.findOncologistById(folder.specialistOncologistId)
      : null;
  const rxs = prescriptionDao.findByFolderId(folder.id);
  const appts = appointmentDao.findByFolderId(folder.id);
  const cases = surgicalCaseDao.findByFolderId(folder.id);
  const tests = diagnosticTestDao.findByFolderId(folder.id);
  const upcoming = appts
    .filter((a) => a.status === AppointmentStatus.SCHEDULED)
    .sort(compareAppointmentsAsc);

    const activeAdm = admissionDao.findActiveByFolderId(folder.id);
    const activeBed = activeAdm ? bedDao.findById(activeAdm.bedId) : null;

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
    surgicalCaseCount: cases.length,
    openSurgicalCaseCount: cases.filter((c) => OPEN_SURGICAL_STATUSES.has(c.status)).length,
    diagnosticTestCount: tests.length,
    pendingTestCount: tests.filter(
      (t) => t.status === DiagnosticTestStatus.ORDERED || t.status === DiagnosticTestStatus.PENDING_REVIEW
    ).length,
    flaggedTestCount: tests.filter((t) => t.status === DiagnosticTestStatus.FLAGGED || t.abnormalFlag).length,
    nextAppointment: upcoming.length
      ? {
          date: upcoming[0].scheduledDate,
          time: upcoming[0].scheduledTime,
          type: upcoming[0].type,
        }
      : null,
    activeAdmissionId: activeAdm ? activeAdm.id : null,
    currentBedCode: activeBed ? activeBed.bedCode : null,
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

function getPayerLabel(patient: Patient | null): string {
  if (!patient) return 'Self-Pay';
  return patient.insurance.type === 'PRIVATE'
    ? `${patient.insurance.companyName} (${patient.insurance.insuranceCode})`
    : `National (${patient.insurance.insuranceCode})`;
}

function compareBillingClaims(a: BillingClaim, b: BillingClaim): number {
  const rank = (s: ClaimStatus) => {
    switch (s) {
      case ClaimStatus.DENIED: return 0;
      case ClaimStatus.SUBMITTED: return 1;
      case ClaimStatus.DRAFT: return 2;
      case ClaimStatus.APPROVED: return 3;
      case ClaimStatus.PAID: return 4;
    }
  };
  const rDiff = rank(a.status) - rank(b.status);
  if (rDiff !== 0) return rDiff;
  return b.serviceDate.localeCompare(a.serviceDate) || b.id - a.id;
}

function enrichBillingClaim(claim: BillingClaim): EnrichedBillingClaim {
  const folder = patientFolderDao.findById(claim.patientFolderId);
  const patient = folder ? patientDao.getPatient(folder.patientIdCode) : null;
  const oncologist =
    folder && folder.specialistOncologistId !== null
      ? userDao.findOncologistById(folder.specialistOncologistId)
      : null;

  return {
    ...claim,
    patientName: patient ? `${patient.name} ${patient.surname}` : folder?.patientIdCode ?? 'Unknown',
    patientIdCode: patient ? patient.idCode : folder?.patientIdCode ?? '—',
    patientBirthDate: patient ? patient.birthDate : '—',
    insuranceType: patient ? patient.insurance.type : 'UNKNOWN',
    oncologistName: oncologist ? `Dr. ${oncologist.name} ${oncologist.surname}` : 'Unassigned',
    amountFormatted: formatCurrency(claim.amountCents),
    coveredFormatted: formatCurrency(claim.insuranceCoveredCents),
    patientDueFormatted: formatCurrency(claim.patientResponsibilityCents),
    folderId: claim.patientFolderId,
  };
}

export const billingController = {
  listClaims(): EnrichedBillingClaim[] {
    return billingClaimDao
      .listAll()
      .sort(compareBillingClaims)
      .map(enrichBillingClaim);
  },

  listClaimsForFolder(folderId: number): EnrichedBillingClaim[] {
    return billingClaimDao
      .findByFolderId(folderId)
      .sort(compareBillingClaims)
      .map(enrichBillingClaim);
  },

  getClaimById(claimId: number): EnrichedBillingClaim | null {
    const raw = billingClaimDao.findById(claimId);
    return raw ? enrichBillingClaim(raw) : null;
  },

  getSummary(): BillingSummary {
    const claims = billingClaimDao.listAll();
    const summary: BillingSummary = {
      totalClaims: claims.length,
      totalBilledCents: 0,
      totalCoveredCents: 0,
      totalPatientDueCents: 0,
      totalCollectedCents: 0,
      totalOutstandingCents: 0,
      draftCount: 0,
      submittedCount: 0,
      approvedCount: 0,
      paidCount: 0,
      deniedCount: 0,
    };
    for (const c of claims) {
      summary.totalBilledCents += c.amountCents;
      summary.totalCoveredCents += c.insuranceCoveredCents;
      summary.totalPatientDueCents += c.patientResponsibilityCents;
      if (c.status === ClaimStatus.PAID) {
        summary.totalCollectedCents += c.amountCents;
        summary.paidCount++;
      } else {
        summary.totalOutstandingCents += c.amountCents;
        if (c.status === ClaimStatus.DRAFT) summary.draftCount++;
        else if (c.status === ClaimStatus.SUBMITTED) summary.submittedCount++;
        else if (c.status === ClaimStatus.APPROVED) summary.approvedCount++;
        else if (c.status === ClaimStatus.DENIED) summary.deniedCount++;
      }
    }
    return summary;
  },

  createClaim(params: {
    createdByUserId: number;
    folderId: number;
    serviceDate: string;
    category: BillingCategory;
    description: string;
    amountRaw: string;
    insuranceCoveredRaw?: string;
    status?: ClaimStatus;
    submittedDate?: string;
    resolvedDate?: string;
    notes?: string;
  }): ActionResult<BillingClaim> {
    const folder = patientFolderDao.findById(params.folderId);
    if (!folder) {
      return { ok: false, error: 'Selected patient folder was not found.' };
    }
    const serviceDate = params.serviceDate.trim();
    if (!isValidDateString(serviceDate)) {
      return { ok: false, error: 'Service date must use YYYY-MM-DD format.' };
    }
    if (!getEnumValues(BillingCategory).includes(params.category)) {
      return { ok: false, error: 'Please select a valid billing category.' };
    }
    const description = params.description.trim();
    if (!description) {
      return { ok: false, error: 'Service description is required.' };
    }
    const amountCents = parseDollarToCents(params.amountRaw);
    if (amountCents === null || amountCents <= 0) {
      return { ok: false, error: 'Total charge must be a valid amount greater than 0.' };
    }
    const coveredRaw = (params.insuranceCoveredRaw ?? '').trim();
    const insuranceCoveredCents = coveredRaw ? parseDollarToCents(coveredRaw) : 0;
    if (insuranceCoveredCents === null || insuranceCoveredCents < 0 || insuranceCoveredCents > amountCents) {
      return { ok: false, error: 'Insurance coverage must be between $0.00 and the total charge.' };
    }
    const status =
      params.status && getEnumValues(ClaimStatus).includes(params.status)
        ? params.status
        : ClaimStatus.DRAFT;

    const today = new Date().toISOString().slice(0, 10);
    const submittedDate =
      (params.submittedDate ?? '').trim() ||
      (status !== ClaimStatus.DRAFT ? serviceDate : '');
    const resolvedDate =
      (params.resolvedDate ?? '').trim() ||
      (status === ClaimStatus.APPROVED || status === ClaimStatus.PAID || status === ClaimStatus.DENIED
        ? today
        : '');

    const patient = patientDao.getPatient(folder.patientIdCode);
    const existingMax = billingClaimDao.listAll().reduce((m, c) => Math.max(m, c.id), 0);
    const year = serviceDate.slice(0, 4);
    const claimNumber = `CLM-${year}-${String(existingMax + 1).padStart(3, '0')}`;

    const claim = billingClaimDao.save({
      claimNumber,
      patientFolderId: folder.id,
      serviceDate,
      category: params.category,
      description,
      amountCents,
      insuranceCoveredCents,
      patientResponsibilityCents: amountCents - insuranceCoveredCents,
      payerLabel: getPayerLabel(patient),
      status,
      submittedDate,
      resolvedDate,
      notes: (params.notes ?? '').trim(),
      createdByUserId: params.createdByUserId,
    });

    return {
      ok: true,
      message: `Created claim ${claim.claimNumber} (${formatCurrency(claim.amountCents)}).`,
      data: claim,
    };
  },

  updateClaim(params: {
    claimId: number;
    status: ClaimStatus;
    insuranceCoveredRaw?: string;
    notes?: string;
  }): ActionResult<BillingClaim> {
    const existing = billingClaimDao.findById(params.claimId);
    if (!existing) {
      return { ok: false, error: 'Billing claim not found.' };
    }
    if (!getEnumValues(ClaimStatus).includes(params.status)) {
      return { ok: false, error: 'Invalid claim status.' };
    }

    let nextCovered = existing.insuranceCoveredCents;
    const rawCov = (params.insuranceCoveredRaw ?? '').trim();
    if (rawCov !== '') {
      const parsed = parseDollarToCents(rawCov);
      if (parsed === null || parsed < 0 || parsed > existing.amountCents) {
        return { ok: false, error: 'Insurance coverage must be between $0.00 and the total charge.' };
      }
      nextCovered = parsed;
    }

    const today = new Date().toISOString().slice(0, 10);
    const submittedDate =
      existing.submittedDate || (params.status !== ClaimStatus.DRAFT ? today : '');
    const resolvedDate =
      params.status === ClaimStatus.APPROVED ||
      params.status === ClaimStatus.PAID ||
      params.status === ClaimStatus.DENIED
        ? existing.resolvedDate || today
        : '';

    const updated = billingClaimDao.save({
      ...existing,
      status: params.status,
      insuranceCoveredCents: nextCovered,
      patientResponsibilityCents: existing.amountCents - nextCovered,
      submittedDate,
      resolvedDate,
      notes: params.notes !== undefined ? params.notes.trim() : existing.notes,
    });

    return {
      ok: true,
      message: `Updated ${updated.claimNumber} to ${params.status.toLowerCase()}.`,
      data: updated,
    };
  },

  deleteClaim(claimId: number): ActionResult {
    const existing = billingClaimDao.findById(claimId);
    if (!existing) {
      return { ok: false, error: 'Billing claim not found.' };
    }
    billingClaimDao.delete(claimId);
    return { ok: true, message: `Removed claim ${existing.claimNumber}.` };
  },
};

function enrichBed(bed: HospitalBed): EnrichedBed {
  const adm = bed.currentAdmissionId !== null ? admissionDao.findById(bed.currentAdmissionId) : null;
  const folder = adm ? patientFolderDao.findById(adm.patientFolderId) : null;
  const patient = folder ? patientDao.getPatient(folder.patientIdCode) : null;
  return {
    ...bed,
    currentAdmissionNumber: adm ? adm.admissionNumber : null,
    occupantPatientName: patient ? `${patient.name} ${patient.surname}` : null,
    occupantPatientIdCode: patient ? patient.idCode : folder?.patientIdCode ?? null,
    occupantFolderId: folder ? folder.id : null,
  };
}

function enrichAdmission(adm: InpatientAdmission): EnrichedAdmission {
  const folder = patientFolderDao.findById(adm.patientFolderId);
  const patient = folder ? patientDao.getPatient(folder.patientIdCode) : null;
  const bed = bedDao.findById(adm.bedId);
  const insuranceSummary = patient
    ? patient.insurance.type === 'PRIVATE'
      ? `${patient.insurance.companyName} (${patient.insurance.insuranceCode})`
      : `National (${patient.insurance.insuranceCode})`
    : '—';

  return {
    ...adm,
    patientName: patient ? `${patient.name} ${patient.surname}` : folder?.patientIdCode ?? 'Unknown',
    patientIdCode: patient ? patient.idCode : folder?.patientIdCode ?? '—',
    patientBirthDate: patient ? patient.birthDate : '—',
    insuranceSummary,
    bedCode: bed ? bed.bedCode : `Bed #${adm.bedId}`,
    ward: bed ? bed.ward : WardType.ONCOLOGY,
    roomNumber: bed ? bed.roomNumber : '—',
    attendingDoctorName: getDoctorLabel(adm.attendingDoctorId),
    folderId: adm.patientFolderId,
  };
}

function compareAdmissions(a: InpatientAdmission, b: InpatientAdmission): number {
  if (a.status !== b.status) {
    return a.status === AdmissionStatus.ADMITTED ? -1 : 1;
  }
  return b.admittedAt.localeCompare(a.admittedAt) || b.id - a.id;
}

export const inpatientController = {
  listBeds(): EnrichedBed[] {
    return bedDao.listAll().map(enrichBed);
  },

  listAvailableBeds(): EnrichedBed[] {
    return bedDao
      .listAll()
      .filter((b) => b.status === BedStatus.AVAILABLE && b.currentAdmissionId === null)
      .map(enrichBed);
  },

  listAdmissions(): EnrichedAdmission[] {
    return admissionDao.listAll().sort(compareAdmissions).map(enrichAdmission);
  },

  listAdmissionsForFolder(folderId: number): EnrichedAdmission[] {
    return admissionDao.findByFolderId(folderId).sort(compareAdmissions).map(enrichAdmission);
  },

  getAdmissionById(admissionId: number): EnrichedAdmission | null {
    const raw = admissionDao.findById(admissionId);
    return raw ? enrichAdmission(raw) : null;
  },

  getSummary(): InpatientSummary {
    const beds = bedDao.listAll();
    const admissions = admissionDao.listAll();
    return {
      totalBeds: beds.length,
      availableBeds: beds.filter((b) => b.status === BedStatus.AVAILABLE).length,
      occupiedBeds: beds.filter((b) => b.status === BedStatus.OCCUPIED).length,
      cleaningOrMaintBeds: beds.filter(
        (b) => b.status === BedStatus.CLEANING || b.status === BedStatus.MAINTENANCE
      ).length,
      activeAdmissions: admissions.filter((a) => a.status === AdmissionStatus.ADMITTED).length,
      dischargedCount: admissions.filter((a) => a.status === AdmissionStatus.DISCHARGED).length,
    };
  },

  addBed(params: {
    bedCode: string;
    ward: WardType;
    roomNumber: string;
    status?: BedStatus;
    notes?: string;
  }): ActionResult<HospitalBed> {
    const bedCode = params.bedCode.trim().toUpperCase();
    const roomNumber = params.roomNumber.trim();
    if (!bedCode || !roomNumber) {
      return { ok: false, error: 'Bed code and room number are required.' };
    }
    if (!getEnumValues(WardType).includes(params.ward)) {
      return { ok: false, error: 'Please select a valid ward.' };
    }
    if (bedDao.findByCode(bedCode)) {
      return { ok: false, error: `Bed ${bedCode} already exists.` };
    }
    const allowedInitial =
      params.status === BedStatus.CLEANING || params.status === BedStatus.MAINTENANCE
        ? params.status
        : BedStatus.AVAILABLE;

    const bed = bedDao.save({
      bedCode,
      ward: params.ward,
      roomNumber,
      status: allowedInitial,
      currentAdmissionId: null,
      notes: (params.notes ?? '').trim(),
    });
    return { ok: true, message: `Added bed ${bed.bedCode} to ${bed.ward.replace('_', ' ')} ward.`, data: bed };
  },

  updateBedStatus(params: {
    bedId: number;
    status: BedStatus;
    notes?: string;
  }): ActionResult<HospitalBed> {
    const bed = bedDao.findById(params.bedId);
    if (!bed) {
      return { ok: false, error: 'Bed not found.' };
    }
    if (params.status === BedStatus.OCCUPIED) {
      return { ok: false, error: 'Use Admit Patient to mark a bed as occupied.' };
    }
    if (!getEnumValues(BedStatus).includes(params.status)) {
      return { ok: false, error: 'Invalid bed status.' };
    }
    if (bed.status === BedStatus.OCCUPIED && bed.currentAdmissionId !== null) {
      return {
        ok: false,
        error: `Bed ${bed.bedCode} is currently occupied. Transfer or discharge the patient first.`,
      };
    }
    const updated = bedDao.save({
      ...bed,
      status: params.status,
      notes: params.notes !== undefined ? params.notes.trim() : bed.notes,
    });
    return { ok: true, message: `Bed ${bed.bedCode} marked as ${params.status.toLowerCase()}.`, data: updated };
  },

  admitPatient(params: {
    folderId: number;
    bedId: number;
    attendingDoctorId: number;
    admittedAt?: string;
    expectedDischargeDate?: string;
    admittingDiagnosis: string;
    wardNotes?: string;
  }): ActionResult<InpatientAdmission> {
    const folder = patientFolderDao.findById(params.folderId);
    if (!folder) {
      return { ok: false, error: 'Selected patient folder was not found.' };
    }
    if (admissionDao.findActiveByFolderId(folder.id)) {
      return { ok: false, error: `Patient ${folder.patientIdCode} already has an active inpatient admission.` };
    }
    const bed = bedDao.findById(params.bedId);
    if (!bed) {
      return { ok: false, error: 'Selected bed was not found.' };
    }
    if (bed.status !== BedStatus.AVAILABLE || bed.currentAdmissionId !== null) {
      return { ok: false, error: `Bed ${bed.bedCode} is not currently available.` };
    }
    const doctor = userDao.findById(params.attendingDoctorId);
    if (!doctor || doctor.userRole !== UserRole.ROLE_DOCTOR) {
      return { ok: false, error: 'Please select a valid attending doctor.' };
    }
    const diagnosis = params.admittingDiagnosis.trim();
    if (!diagnosis) {
      return { ok: false, error: 'Admitting diagnosis is required.' };
    }
    const admittedAt = (params.admittedAt ?? '').trim() || new Date().toISOString().slice(0, 10);
    if (!isValidDateString(admittedAt)) {
      return { ok: false, error: 'Admission date must use YYYY-MM-DD format.' };
    }
    const expectedDischargeDate = (params.expectedDischargeDate ?? '').trim();
    if (expectedDischargeDate && !isValidDateString(expectedDischargeDate)) {
      return { ok: false, error: 'Expected discharge date must use YYYY-MM-DD format.' };
    }

    const existingMax = admissionDao.listAll().reduce((m, a) => Math.max(m, a.id), 0);
    const year = admittedAt.slice(0, 4);
    const admissionNumber = `ADM-${year}-${String(existingMax + 1).padStart(3, '0')}`;

    const admission = admissionDao.save({
      admissionNumber,
      patientFolderId: folder.id,
      bedId: bed.id,
      attendingDoctorId: doctor.id,
      admittedAt,
      expectedDischargeDate,
      dischargedAt: '',
      status: AdmissionStatus.ADMITTED,
      admittingDiagnosis: diagnosis,
      wardNotes: (params.wardNotes ?? '').trim(),
      dischargeSummary: '',
      dischargeInstructions: '',
      dischargeMedications: '',
      followUpPlan: '',
    });

    bedDao.save({
      ...bed,
      status: BedStatus.OCCUPIED,
      currentAdmissionId: admission.id,
    });

    return {
      ok: true,
      message: `Admitted ${folder.patientIdCode} to ${bed.bedCode} (${admission.admissionNumber}).`,
      data: admission,
    };
  },

  transferBed(params: {
    admissionId: number;
    newBedId: number;
    reason?: string;
  }): ActionResult<InpatientAdmission> {
    const adm = admissionDao.findById(params.admissionId);
    if (!adm) {
      return { ok: false, error: 'Admission not found.' };
    }
    if (adm.status !== AdmissionStatus.ADMITTED) {
      return { ok: false, error: 'Cannot transfer a discharged patient.' };
    }
    if (adm.bedId === params.newBedId) {
      return { ok: false, error: 'Patient is already assigned to that bed.' };
    }
    const newBed = bedDao.findById(params.newBedId);
    if (!newBed || newBed.status !== BedStatus.AVAILABLE || newBed.currentAdmissionId !== null) {
      return { ok: false, error: 'Selected destination bed is not available.' };
    }
    const oldBed = bedDao.findById(adm.bedId);
    if (oldBed) {
      bedDao.save({
        ...oldBed,
        status: BedStatus.CLEANING,
        currentAdmissionId: null,
      });
    }
    bedDao.save({
      ...newBed,
      status: BedStatus.OCCUPIED,
      currentAdmissionId: adm.id,
    });

    const noteSuffix = (params.reason ?? '').trim()
      ? `\n[Transfer ${new Date().toISOString().slice(0, 10)}] Moved from ${oldBed?.bedCode ?? 'previous bed'} to ${newBed.bedCode}: ${params.reason!.trim()}`
      : `\n[Transfer ${new Date().toISOString().slice(0, 10)}] Moved from ${oldBed?.bedCode ?? 'previous bed'} to ${newBed.bedCode}.`;

    const updated = admissionDao.save({
      ...adm,
      bedId: newBed.id,
      wardNotes: (adm.wardNotes ? adm.wardNotes + noteSuffix : noteSuffix.trim()),
    });
    return {
      ok: true,
      message: `Transferred ${adm.admissionNumber} to ${newBed.bedCode}. ${oldBed ? oldBed.bedCode + ' marked for cleaning.' : ''}`.trim(),
      data: updated,
    };
  },

  updateWardNotes(params: {
    admissionId: number;
    wardNotes: string;
    expectedDischargeDate?: string;
  }): ActionResult<InpatientAdmission> {
    const adm = admissionDao.findById(params.admissionId);
    if (!adm) {
      return { ok: false, error: 'Admission not found.' };
    }
    const expectedDischargeDate = (params.expectedDischargeDate ?? adm.expectedDischargeDate).trim();
    if (expectedDischargeDate && !isValidDateString(expectedDischargeDate)) {
      return { ok: false, error: 'Expected discharge date must use YYYY-MM-DD format.' };
    }
    const updated = admissionDao.save({
      ...adm,
      wardNotes: params.wardNotes.trim(),
      expectedDischargeDate,
    });
    return { ok: true, message: `Updated ward notes for ${adm.admissionNumber}.`, data: updated };
  },

  dischargePatient(params: {
    admissionId: number;
    dischargedAt?: string;
    dischargeSummary: string;
    dischargeInstructions?: string;
    dischargeMedications?: string;
    followUpPlan?: string;
  }): ActionResult<InpatientAdmission> {
    const adm = admissionDao.findById(params.admissionId);
    if (!adm) {
      return { ok: false, error: 'Admission not found.' };
    }
    if (adm.status === AdmissionStatus.DISCHARGED) {
      return { ok: false, error: 'Patient has already been discharged.' };
    }
    const summary = params.dischargeSummary.trim();
    if (!summary) {
      return { ok: false, error: 'Clinical discharge summary is required.' };
    }
    const dischargedAt = (params.dischargedAt ?? '').trim() || new Date().toISOString().slice(0, 10);
    if (!isValidDateString(dischargedAt)) {
      return { ok: false, error: 'Discharge date must use YYYY-MM-DD format.' };
    }

    const bed = bedDao.findById(adm.bedId);
    if (bed && bed.currentAdmissionId === adm.id) {
      bedDao.save({
        ...bed,
        status: BedStatus.CLEANING,
        currentAdmissionId: null,
      });
    }

    const updated = admissionDao.save({
      ...adm,
      status: AdmissionStatus.DISCHARGED,
      dischargedAt,
      dischargeSummary: summary,
      dischargeInstructions: (params.dischargeInstructions ?? '').trim(),
      dischargeMedications: (params.dischargeMedications ?? '').trim(),
      followUpPlan: (params.followUpPlan ?? '').trim(),
    });
    return {
      ok: true,
      message: `Discharged ${adm.admissionNumber}. ${bed ? bed.bedCode + ' marked for cleaning.' : ''}`.trim(),
      data: updated,
    };
  },

  deleteAdmission(admissionId: number): ActionResult {
    const adm = admissionDao.findById(admissionId);
    if (!adm) {
      return { ok: false, error: 'Admission not found.' };
    }
    if (adm.status === AdmissionStatus.ADMITTED) {
      const bed = bedDao.findById(adm.bedId);
      if (bed && bed.currentAdmissionId === adm.id) {
        bedDao.save({
          ...bed,
          status: BedStatus.CLEANING,
          currentAdmissionId: null,
        });
      }
    }
    admissionDao.delete(admissionId);
    return { ok: true, message: `Removed admission ${adm.admissionNumber}.` };
  },
};

export interface EnrichedMedicine extends Medicine {
  prescriptionCount: number;
  pendingDispenseCount: number;
  stockStatus: StockStatus;
  isExpiringSoon: boolean;
}

export interface EnrichedDispensingRecord extends DispensingRecord {
  patientName: string;
  patientIdCode: string;
  medicineName: string;
  medicineSku: string;
  unitLabel: string;
  dosage: string;
  frequency: string;
  stockQty: number;
  stockStatus: StockStatus;
  safetyAlertSummary: string;
  hasSevereAllergy: boolean;
}

export interface PharmacySummary {
  totalMedicines: number;
  lowStockCount: number;
  outOfStockCount: number;
  expiringSoonCount: number;
  pendingDispenses: number;
  readyDispenses: number;
  dispensedCount: number;
}

export interface SafetyCheckResult {
  allergyHits: Array<{ substance: string; reaction: string; severity: AllergySeverity; matchReason: string }>;
  hasSevereAllergy: boolean;
  duplicateActiveRx: boolean;
  summary: string;
}

export function computeStockStatus(m: Medicine): StockStatus {
  if (m.stockQty <= 0) return StockStatus.OUT_OF_STOCK;
  if (m.stockQty <= m.reorderLevel) return StockStatus.LOW_STOCK;
  return StockStatus.IN_STOCK;
}

function isExpiringWithinDays(expiryDate: string, days: number): boolean {
  if (!expiryDate || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) return false;
  const now = Date.now();
  const exp = new Date(expiryDate + 'T00:00:00Z').getTime();
  const diffDays = (exp - now) / (1000 * 60 * 60 * 24);
  return diffDays <= days;
}

export function checkPrescriptionSafety(
  patient: Patient | null,
  medicine: Medicine,
  folderId: number,
  excludeRxId?: number
): SafetyCheckResult {
  const allergyHits: SafetyCheckResult['allergyHits'] = [];
  if (patient && Array.isArray(patient.allergies)) {
    const medNameLower = medicine.name.toLowerCase();
    const tags = (medicine.contraindications || []).map((t) => t.toLowerCase());
    for (const allergy of patient.allergies) {
      const subLower = allergy.substance.trim().toLowerCase();
      if (!subLower) continue;
      if (medNameLower.includes(subLower) || subLower.includes(medNameLower)) {
        allergyHits.push({
          ...allergy,
          matchReason: `Matches ${medicine.name}`,
        });
      } else {
        const matchedTag = tags.find((t) => t.includes(subLower) || subLower.includes(t));
        if (matchedTag) {
          allergyHits.push({
            ...allergy,
            matchReason: `Class tag "${matchedTag}"`,
          });
        }
      }
    }
  }

  const duplicateActiveRx = prescriptionDao
    .findByFolderId(folderId)
    .some(
      (rx) =>
        rx.id !== excludeRxId &&
        rx.medicineId === medicine.id &&
        rx.status === PrescriptionStatus.ACTIVE
    );

  const hasSevereAllergy = allergyHits.some((h) => h.severity === AllergySeverity.SEVERE);
  const parts: string[] = [];
  for (const hit of allergyHits) {
    parts.push(`${formatAllergySeverity(hit.severity)} allergy: ${hit.substance}${hit.reaction ? ' (' + hit.reaction + ')' : ''}`);
  }
  if (duplicateActiveRx) {
    parts.push(`Duplicate active ${medicine.name} regimen`);
  }
  return {
    allergyHits,
    hasSevereAllergy,
    duplicateActiveRx,
    summary: parts.join(' · '),
  };
}

function formatAllergySeverity(s: AllergySeverity): string {
  if (s === AllergySeverity.SEVERE) return 'SEVERE';
  if (s === AllergySeverity.MODERATE) return 'Moderate';
  return 'Mild';
}

function enrichMedicine(m: Medicine): EnrichedMedicine {
  const rxCount = prescriptionDao.listAll().filter((rx) => rx.medicineId === m.id).length;
  const pendingDispenseCount = dispensingDao
    .listAll()
    .filter(
      (d) =>
        d.medicineId === m.id &&
        (d.status === DispensingStatus.PENDING || d.status === DispensingStatus.READY)
    ).length;
  return {
    ...m,
    prescriptionCount: rxCount,
    pendingDispenseCount,
    stockStatus: computeStockStatus(m),
    isExpiringSoon: isExpiringWithinDays(m.expiryDate, 60),
  };
}

function enrichDispensingRecord(rec: DispensingRecord): EnrichedDispensingRecord {
  const folder = patientFolderDao.findById(rec.patientFolderId);
  const patient = folder ? patientDao.getPatient(folder.patientIdCode) : null;
  const medicine = medicineDao.findById(rec.medicineId);
  const rx = prescriptionDao.findById(rec.prescriptionId);
  const safety = medicine
    ? checkPrescriptionSafety(patient, medicine, rec.patientFolderId, rec.prescriptionId)
    : { hasSevereAllergy: false, summary: '' };

  return {
    ...rec,
    patientName: patient ? `${patient.name} ${patient.surname}` : folder?.patientIdCode ?? 'Unknown',
    patientIdCode: patient ? patient.idCode : folder?.patientIdCode ?? '—',
    medicineName: medicine ? medicine.name : `Medicine #${rec.medicineId}`,
    medicineSku: medicine ? medicine.sku : '—',
    unitLabel: medicine ? medicine.unitLabel : 'unit',
    dosage: rx ? rx.dosage : '—',
    frequency: rx ? rx.frequency : '—',
    stockQty: medicine ? medicine.stockQty : 0,
    stockStatus: medicine ? computeStockStatus(medicine) : StockStatus.OUT_OF_STOCK,
    safetyAlertSummary: rx?.safetyAlertSummary || safety.summary,
    hasSevereAllergy: safety.hasSevereAllergy,
  };
}

function compareDispensing(a: DispensingRecord, b: DispensingRecord): number {
  const rank = (s: DispensingStatus) => {
    switch (s) {
      case DispensingStatus.PENDING: return 0;
      case DispensingStatus.READY: return 1;
      case DispensingStatus.ON_HOLD: return 2;
      case DispensingStatus.DISPENSED: return 3;
    }
  };
  const rDiff = rank(a.status) - rank(b.status);
  if (rDiff !== 0) return rDiff;
  return b.id - a.id;
}

export const pharmacyController = {
  getSummary(): PharmacySummary {
    const meds = medicineDao.listMedicines();
    const records = dispensingDao.listAll();
    return {
      totalMedicines: meds.length,
      lowStockCount: meds.filter((m) => computeStockStatus(m) === StockStatus.LOW_STOCK).length,
      outOfStockCount: meds.filter((m) => computeStockStatus(m) === StockStatus.OUT_OF_STOCK).length,
      expiringSoonCount: meds.filter((m) => isExpiringWithinDays(m.expiryDate, 60)).length,
      pendingDispenses: records.filter((r) => r.status === DispensingStatus.PENDING).length,
      readyDispenses: records.filter((r) => r.status === DispensingStatus.READY).length,
      dispensedCount: records.filter((r) => r.status === DispensingStatus.DISPENSED).length,
    };
  },

  listInventory(): EnrichedMedicine[] {
    return medicineDao
      .listMedicines()
      .map(enrichMedicine)
      .sort((a, b) => {
        const rank = (s: StockStatus) =>
          s === StockStatus.OUT_OF_STOCK ? 0 : s === StockStatus.LOW_STOCK ? 1 : 2;
        const rDiff = rank(a.stockStatus) - rank(b.stockStatus);
        return rDiff !== 0 ? rDiff : a.name.localeCompare(b.name);
      });
  },

  listDispensingQueue(): EnrichedDispensingRecord[] {
    return dispensingDao.listAll().sort(compareDispensing).map(enrichDispensingRecord);
  },

  adjustStock(params: {
    medicineId: number;
    setQty?: number;
    deltaQty?: number;
    reorderLevel?: number;
    lotNumber?: string;
    expiryDate?: string;
    unitLabel?: string;
    contraindicationsRaw?: string;
  }): ActionResult<Medicine> {
    const med = medicineDao.findById(params.medicineId);
    if (!med) {
      return { ok: false, error: 'Medicine not found.' };
    }
    let nextQty = med.stockQty;
    if (params.setQty !== undefined && Number.isFinite(params.setQty)) {
      nextQty = Math.floor(params.setQty);
    } else if (params.deltaQty !== undefined && Number.isFinite(params.deltaQty)) {
      nextQty = med.stockQty + Math.floor(params.deltaQty);
    }
    if (nextQty < 0) {
      return { ok: false, error: `Stock quantity cannot be negative (current: ${med.stockQty}).` };
    }
    const nextReorder =
      params.reorderLevel !== undefined && Number.isFinite(params.reorderLevel) && params.reorderLevel >= 0
        ? Math.floor(params.reorderLevel)
        : med.reorderLevel;
    const expiryDate = params.expiryDate !== undefined ? params.expiryDate.trim() : med.expiryDate;
    if (expiryDate && !isValidDateString(expiryDate)) {
      return { ok: false, error: 'Expiry date must use YYYY-MM-DD format.' };
    }
    const contraindications =
      params.contraindicationsRaw !== undefined
        ? params.contraindicationsRaw
            .split(/[,;\n]+/)
            .map((s) => s.trim().toLowerCase())
            .filter((s) => s.length > 0)
        : med.contraindications;

    const updated = medicineDao.save({
      ...med,
      stockQty: nextQty,
      reorderLevel: nextReorder,
      lotNumber: params.lotNumber !== undefined ? params.lotNumber.trim() : med.lotNumber,
      expiryDate,
      unitLabel: (params.unitLabel !== undefined ? params.unitLabel.trim() : med.unitLabel) || med.unitLabel,
      contraindications,
    });
    return {
      ok: true,
      message: `Updated ${updated.name} stock to ${updated.stockQty} ${updated.unitLabel}(s).`,
      data: updated,
    };
  },

  createDispenseOrder(params: {
    prescriptionId: number;
    quantity?: number;
    status?: DispensingStatus;
    notes?: string;
    createdAt?: string;
  }): ActionResult<DispensingRecord> {
    const rx = prescriptionDao.findById(params.prescriptionId);
    if (!rx) {
      return { ok: false, error: 'Prescription not found.' };
    }
    const med = medicineDao.findById(rx.medicineId);
    if (!med) {
      return { ok: false, error: 'Medicine not found.' };
    }
    const quantity = Math.max(1, Math.floor(params.quantity ?? 1));
    const status =
      params.status && getEnumValues(DispensingStatus).includes(params.status)
        ? params.status
        : DispensingStatus.PENDING;

    const rec = dispensingDao.save({
      prescriptionId: rx.id,
      patientFolderId: rx.patientFolderId,
      medicineId: med.id,
      quantity,
      status,
      lotNumber: med.lotNumber,
      dispensedByUsername: status === DispensingStatus.DISPENSED ? 'pharmacy' : '',
      dispensedAt: status === DispensingStatus.DISPENSED ? (params.createdAt || new Date().toISOString().slice(0, 10)) : '',
      notes: (params.notes ?? '').trim(),
      createdAt: (params.createdAt ?? '').trim() || new Date().toISOString().slice(0, 10),
    });
    prescriptionDao.save({ ...rx, dispensingStatus: status });
    return {
      ok: true,
      message: `Queued ${quantity} ${med.unitLabel}(s) of ${med.name} for dispensing.`,
      data: rec,
    };
  },

  updateDispenseStatus(params: {
    dispenseId: number;
    status: DispensingStatus;
    quantity?: number;
    lotNumber?: string;
    notes?: string;
    actorUsername: string;
  }): ActionResult<DispensingRecord> {
    const rec = dispensingDao.findById(params.dispenseId);
    if (!rec) {
      return { ok: false, error: 'Dispensing order not found.' };
    }
    if (!getEnumValues(DispensingStatus).includes(params.status)) {
      return { ok: false, error: 'Invalid dispensing status.' };
    }
    const med = medicineDao.findById(rec.medicineId);
    if (!med) {
      return { ok: false, error: 'Linked medicine not found.' };
    }
    const nextQty =
      params.quantity !== undefined && Number.isFinite(params.quantity) && params.quantity > 0
        ? Math.floor(params.quantity)
        : rec.quantity;

    let alertSuffix = '';
    if (params.status === DispensingStatus.DISPENSED && rec.status !== DispensingStatus.DISPENSED) {
      if (med.stockQty < nextQty) {
        return {
          ok: false,
          error: `Insufficient stock for ${med.name}: ${med.stockQty} ${med.unitLabel}(s) on hand, ${nextQty} requested.`,
        };
      }
      const remainingQty = med.stockQty - nextQty;
      medicineDao.save({
        ...med,
        stockQty: remainingQty,
      });
      if (remainingQty <= 0) {
        alertSuffix = ` Alert: ${med.name} is now OUT OF STOCK.`;
      } else if (remainingQty <= med.reorderLevel) {
        alertSuffix = ` Alert: ${med.name} is LOW STOCK (${remainingQty} left).`;
      }
    }

    const updated = dispensingDao.save({
      ...rec,
      quantity: nextQty,
      status: params.status,
      lotNumber: (params.lotNumber ?? '').trim() || rec.lotNumber || med.lotNumber,
      notes: params.notes !== undefined ? params.notes.trim() : rec.notes,
      dispensedByUsername:
        params.status === DispensingStatus.DISPENSED ? params.actorUsername : rec.dispensedByUsername,
      dispensedAt:
        params.status === DispensingStatus.DISPENSED
          ? rec.dispensedAt || new Date().toISOString().slice(0, 10)
          : rec.dispensedAt,
    });

    const rx = prescriptionDao.findById(rec.prescriptionId);
    if (rx) {
      prescriptionDao.save({ ...rx, dispensingStatus: params.status });
    }

    return {
      ok: true,
      message: `Dispense #${updated.id} (${med.name}) marked ${params.status.toLowerCase().replace('_', ' ')}.${alertSuffix}`,
      data: updated,
    };
  },
};

export const allergyController = {
  addAllergy(params: {
    patientIdCode: string;
    substance: string;
    reaction: string;
    severity: AllergySeverity;
  }): ActionResult<Patient> {
    const patient = patientDao.getPatient(params.patientIdCode);
    if (!patient) {
      return { ok: false, error: 'Patient not found.' };
    }
    const substance = params.substance.trim();
    if (!substance) {
      return { ok: false, error: 'Allergy substance or drug class is required.' };
    }
    if (!getEnumValues(AllergySeverity).includes(params.severity)) {
      return { ok: false, error: 'Invalid allergy severity.' };
    }
    const current = Array.isArray(patient.allergies) ? patient.allergies : [];
    if (current.some((a) => a.substance.toLowerCase() === substance.toLowerCase())) {
      return { ok: false, error: `${substance} is already listed on this patient's allergy profile.` };
    }
    const entry: PatientAllergy = {
      substance,
      reaction: params.reaction.trim() || 'Unspecified reaction',
      severity: params.severity,
    };
    const updated = { ...patient, allergies: [...current, entry] };
    patientDao.save(updated);
    return {
      ok: true,
      message: `Added ${substance} (${params.severity.toLowerCase()}) allergy to ${patient.name} ${patient.surname}.`,
      data: updated,
    };
  },

  removeAllergy(patientIdCode: string, substance: string): ActionResult<Patient> {
    const patient = patientDao.getPatient(patientIdCode);
    if (!patient) {
      return { ok: false, error: 'Patient not found.' };
    }
    const target = substance.trim().toLowerCase();
    const current = Array.isArray(patient.allergies) ? patient.allergies : [];
    const next = current.filter((a) => a.substance.toLowerCase() !== target);
    if (next.length === current.length) {
      return { ok: false, error: 'Allergy entry not found.' };
    }
    const updated = { ...patient, allergies: next };
    patientDao.save(updated);
    return { ok: true, message: `Removed "${substance}" allergy.`, data: updated };
  },
};

export const prescriptionController = {
  requestRefill(params: {
    prescriptionId: number;
    note?: string;
    requestedAt?: string;
  }): ActionResult<Prescription> {
    const rx = prescriptionDao.findById(params.prescriptionId);
    if (!rx) {
      return { ok: false, error: 'Prescription not found.' };
    }
    if (rx.status !== PrescriptionStatus.ACTIVE) {
      return { ok: false, error: 'Only active prescriptions are eligible for refill requests.' };
    }
    if (rx.refillStatus === RefillStatus.REQUESTED) {
      return { ok: false, error: 'A refill request is already pending for this prescription.' };
    }
    const remaining = Math.max(0, (rx.refillsTotal ?? 0) - (rx.refillsUsed ?? 0));
    if (remaining <= 0) {
      return { ok: false, error: 'No refills remain on this prescription. Contact the oncologist to renew.' };
    }
    const medicine = medicineDao.findById(rx.medicineId);
    const updated = prescriptionDao.save({
      ...rx,
      refillStatus: RefillStatus.REQUESTED,
      refillRequestedAt: (params.requestedAt ?? '').trim() || new Date().toISOString().slice(0, 10),
      refillRequestNote: (params.note ?? '').trim(),
    });
    return {
      ok: true,
      message: `Refill requested for ${medicine ? medicine.name : 'prescription #' + rx.id}.`,
      data: updated,
    };
  },
};

export const auditController = {
  record(params: {
    actorUserId: number | null;
    actorUsername: string;
    actorRole: string;
    category: AuditCategory;
    action: string;
    summary: string;
    targetLabel: string;
    timestamp?: string;
  }): AuditLogEntry {
    return auditLogDao.record({
      timestamp: params.timestamp || new Date().toISOString(),
      actorUserId: params.actorUserId,
      actorUsername: params.actorUsername,
      actorRole: params.actorRole,
      category: params.category,
      action: params.action,
      summary: params.summary,
      targetLabel: params.targetLabel,
    });
  },

  listEntries(): AuditLogEntry[] {
    return auditLogDao.listAll();
  },

  countEntries(): number {
    return auditLogDao.listAll().length;
  },
};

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

  async updateStaffAccount(params: {
    actorAdminId: number;
    targetUserId: number;
    username: string;
    newPassword?: string;
    userRole?: UserRole;
    name?: string;
    surname?: string;
    profId?: string;
    oncologistType?: OncologistType;
    levelOfCareer?: LevelOfCareer;
    surgeonType?: SurgeonType;
  }): Promise<ActionResult<SafeUser>> {
    const target = userDao.findById(params.targetUserId);
    if (!target) {
      return { ok: false, error: 'Staff account not found.' };
    }

    const cleanUsername = params.username.trim();
    if (!cleanUsername) {
      return { ok: false, error: 'Username is required.' };
    }
    const existingByUsername = userDao.findByUsername(cleanUsername);
    if (existingByUsername && existingByUsername.id !== target.id) {
      return { ok: false, error: `Username "${cleanUsername}" is already taken.` };
    }

    const nextPassword = (params.newPassword ?? '').trim();
    if (nextPassword && nextPassword.length < 6) {
      return { ok: false, error: 'New password must be at least 6 characters.' };
    }
    const passwordHash = nextPassword ? await bcrypt.hash(nextPassword, SALT_ROUNDS) : target.passwordHash;

    // Preserve ROLE_DOCTOR for typed specialists unless a generic staff account is changed.
    let nextRole = target.userRole;
    if (!target.doctorKind && params.userRole && getEnumValues(UserRole).includes(params.userRole)) {
      if (target.userRole === UserRole.ROLE_ADMIN && params.userRole !== UserRole.ROLE_ADMIN) {
        if (target.id === params.actorAdminId) {
          return { ok: false, error: 'You cannot remove your own Administrator role.' };
        }
        const adminCount = userDao.listAll().filter((u) => u.userRole === UserRole.ROLE_ADMIN).length;
        if (adminCount <= 1) {
          return { ok: false, error: 'At least one Administrator account must remain.' };
        }
      }
      nextRole = params.userRole;
    }

    if (target.doctorKind === 'ONCOLOGIST') {
      const onc = target as Oncologist;
      const name = (params.name ?? onc.name).trim();
      const surname = (params.surname ?? onc.surname).trim();
      const profId = (params.profId ?? onc.profId).trim();
      const oncologistType =
        params.oncologistType && getEnumValues(OncologistType).includes(params.oncologistType)
          ? params.oncologistType
          : onc.oncologistType;
      const levelOfCareer =
        params.levelOfCareer && getEnumValues(LevelOfCareer).includes(params.levelOfCareer)
          ? params.levelOfCareer
          : onc.levelOfCareer;
      if (!name || !surname || !profId) {
        return { ok: false, error: 'Name, surname, and professional ID are required.' };
      }
      const updated: Oncologist = {
        ...onc,
        username: cleanUsername,
        passwordHash,
        name,
        surname,
        profId,
        oncologistType,
        levelOfCareer,
      };
      userDao.save(updated);
      return { ok: true, message: `Updated Dr. ${name} ${surname}.`, data: toSafeUser(updated) };
    }

    if (target.doctorKind === 'SURGEON') {
      const sur = target as Surgeon;
      const name = (params.name ?? sur.name).trim();
      const surname = (params.surname ?? sur.surname).trim();
      const profId = (params.profId ?? sur.profId).trim();
      const surgeonType =
        params.surgeonType && getEnumValues(SurgeonType).includes(params.surgeonType)
          ? params.surgeonType
          : sur.surgeonType;
      if (!name || !surname || !profId) {
        return { ok: false, error: 'Name, surname, and professional ID are required.' };
      }
      const updated: Surgeon = {
        ...sur,
        username: cleanUsername,
        passwordHash,
        name,
        surname,
        profId,
        surgeonType,
      };
      userDao.save(updated);
      return { ok: true, message: `Updated Dr. ${name} ${surname}.`, data: toSafeUser(updated) };
    }

    const updated: User = {
      ...target,
      username: cleanUsername,
      passwordHash,
      userRole: nextRole,
    };
    userDao.save(updated);
    return { ok: true, message: `Updated account "${cleanUsername}".`, data: toSafeUser(updated) };
  },

  deleteStaffAccount(actorAdminId: number, targetUserId: number): ActionResult {
    const target = userDao.findById(targetUserId);
    if (!target) {
      return { ok: false, error: 'Staff account not found.' };
    }
    if (target.id === actorAdminId) {
      return { ok: false, error: 'You cannot delete your own account while signed in.' };
    }
    if (target.userRole === UserRole.ROLE_ADMIN) {
      const adminCount = userDao.listAll().filter((u) => u.userRole === UserRole.ROLE_ADMIN).length;
      if (adminCount <= 1) {
        return { ok: false, error: 'Cannot delete the last remaining Administrator account.' };
      }
    }
    if (target.doctorKind === 'ONCOLOGIST') {
      const assigned = patientFolderDao.findPatientFoldersByOncologist(target.id);
      if (assigned.length > 0) {
        return {
          ok: false,
          error: `Cannot delete ${getDoctorLabel(target.id)} while assigned to ${assigned.length} patient folder(s). Reassign them first.`,
        };
      }
    }
    if (target.doctorKind === 'SURGEON') {
      const openCases = surgicalCaseDao
        .findBySurgeonId(target.id)
        .filter((c) => OPEN_SURGICAL_STATUSES.has(c.status));
      if (openCases.length > 0) {
        return {
          ok: false,
          error: `Cannot delete ${getDoctorLabel(target.id)} while assigned to ${openCases.length} open surgical case(s).`,
        };
      }
    }
    userDao.delete(target.id);
    return { ok: true, message: `Removed account "${target.username}".` };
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

  listUsers(): AdminUserRow[] {
    return userDao.listAll().map((u) => {
      const safe = toSafeUser(u);
      const isOnc = u.doctorKind === 'ONCOLOGIST';
      const isSur = u.doctorKind === 'SURGEON';
      const displayName =
        isOnc || isSur
          ? `Dr. ${(u as Oncologist | Surgeon).name} ${(u as Oncologist | Surgeon).surname}`
          : u.username;
      return {
        ...safe,
        displayName,
        firstName: isOnc || isSur ? (u as Oncologist | Surgeon).name : undefined,
        surname: isOnc || isSur ? (u as Oncologist | Surgeon).surname : undefined,
        profId: isOnc || isSur ? (u as Oncologist | Surgeon).profId : undefined,
        specialtyRaw: isOnc
          ? (u as Oncologist).oncologistType
          : isSur
            ? (u as Surgeon).surgeonType
            : undefined,
        levelOfCareerRaw: isOnc ? (u as Oncologist).levelOfCareer : undefined,
        assignedFolderCount: isOnc ? patientFolderDao.findPatientFoldersByOncologist(u.id).length : 0,
        openCaseCount: isSur
          ? surgicalCaseDao
              .findBySurgeonId(u.id)
              .filter((c) => OPEN_SURGICAL_STATUSES.has(c.status)).length
          : 0,
      };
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

  countOpenSurgicalCases(): number {
    return surgicalCaseDao
      .listAll()
      .filter((c) => OPEN_SURGICAL_STATUSES.has(c.status)).length;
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
      message: `Patient folder #${patientFolderId}, linked prescriptions, visits, diagnostics, surgical cases, billing claims, and inpatient admissions removed.`,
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
    billingClaims: EnrichedBillingClaim[];
    admissions: EnrichedAdmission[];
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
    const billingClaims = rawFolder ? billingController.listClaimsForFolder(rawFolder.id) : [];
    const admissions = rawFolder ? inpatientController.listAdmissionsForFolder(rawFolder.id) : [];
    return {
      patient,
      folder,
      prescriptions,
      appointments,
      billingClaims,
      admissions,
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
      allergies: [],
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
        const nextFolder: PatientFolder = {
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
  addMedicineToCatalogue(
    name: string,
    pharmCompany: string,
    options?: {
      sku?: string;
      stockQty?: number;
      reorderLevel?: number;
      unitLabel?: string;
      lotNumber?: string;
      expiryDate?: string;
      contraindications?: string[];
    }
  ): ActionResult<Medicine> {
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
    const nextNum = medicineDao.listMedicines().reduce((max, m) => Math.max(max, m.id), 0) + 1;
    const prefix = cleanName.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'MED';
    const sku = (options?.sku ?? '').trim().toUpperCase() || `RX-${prefix}-${String(nextNum).padStart(3, '0')}`;
    const medicine = medicineDao.save({
      name: cleanName,
      pharmCompany: cleanCompany,
      sku,
      stockQty: Math.max(0, Math.floor(options?.stockQty ?? 10)),
      reorderLevel: Math.max(0, Math.floor(options?.reorderLevel ?? 5)),
      unitLabel: (options?.unitLabel ?? '').trim() || 'vial',
      lotNumber: (options?.lotNumber ?? '').trim() || `LOT-${new Date().getUTCFullYear()}-${String(nextNum).padStart(2, '0')}`,
      expiryDate: (options?.expiryDate ?? '').trim(),
      contraindications: (options?.contraindications ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
    });
    return {
      ok: true,
      message: `${medicine.name} has been added to the catalogue.`,
      data: medicine,
    };
  },

  updateMedicine(id: number, name: string, pharmCompany: string, contraindicationsRaw?: string): ActionResult<Medicine> {
    const medicine = medicineDao.findById(id);
    if (!medicine) {
      return { ok: false, error: 'Medicine not found.' };
    }
    const cleanName = name.trim();
    const cleanCompany = pharmCompany.trim();
    if (!cleanName || !cleanCompany) {
      return { ok: false, error: 'Medicine name and pharmaceutical company are required.' };
    }
    const duplicate = medicineDao
      .listMedicines()
      .find(
        (m) =>
          m.id !== id &&
          m.name.toLowerCase() === cleanName.toLowerCase() &&
          m.pharmCompany.toLowerCase() === cleanCompany.toLowerCase()
      );
    if (duplicate) {
      return { ok: false, error: `${cleanName} from ${cleanCompany} already exists.` };
    }
    const contraindications =
      contraindicationsRaw !== undefined
        ? contraindicationsRaw
            .split(/[,;\n]+/)
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean)
        : medicine.contraindications;
    const updated = medicineDao.save({
      ...medicine,
      name: cleanName,
      pharmCompany: cleanCompany,
      contraindications,
    });
    return { ok: true, message: `Updated ${updated.name}.`, data: updated };
  },

  deleteMedicine(id: number): ActionResult {
    const medicine = medicineDao.findById(id);
    if (!medicine) {
      return { ok: false, error: 'Medicine not found.' };
    }
    const rxCount = prescriptionDao.listAll().filter((rx) => rx.medicineId === id).length;
    if (rxCount > 0) {
      return {
        ok: false,
        error: `Cannot delete ${medicine.name} because it is referenced by ${rxCount} prescription(s).`,
      };
    }
    medicineDao.delete(id);
    return { ok: true, message: `Removed ${medicine.name} from the catalogue.` };
  },

  listMedicines(): EnrichedMedicine[] {
    return medicineDao.listMedicines().map(enrichMedicine);
  },

  listSurgeons(): SafeSurgeon[] {
    return adminController.listSurgeons();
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
    surgicalCases: EnrichedSurgicalCase[];
    diagnosticTests: EnrichedDiagnosticTest[];
    admissions: EnrichedAdmission[];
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
    const surgicalCases = surgicalCaseDao
      .findByFolderId(raw.id)
      .sort(compareSurgicalCases)
      .map(enrichSurgicalCase);
    const diagnosticTests = diagnosticTestDao
      .findByFolderId(raw.id)
      .sort(compareDiagnosticTests)
      .map(enrichDiagnosticTest);
    const admissions = inpatientController.listAdmissionsForFolder(raw.id);
    return {
      folder: enrichFolder(raw),
      prescriptions,
      appointments,
      surgicalCases,
      diagnosticTests,
      admissions,
    };
  },

  listDiagnosticTestsForDoctor(userId: number): EnrichedDiagnosticTest[] {
    const user = userDao.findById(userId);
    if (!user) return [];
    const folderIds =
      user.doctorKind === 'SURGEON'
        ? new Set(surgicalCaseDao.findBySurgeonId(user.id).map((c) => c.patientFolderId))
        : new Set(patientFolderDao.findPatientFoldersByOncologist(user.id).map((f) => f.id));
    return diagnosticTestDao
      .listAll()
      .filter((t) => folderIds.has(t.patientFolderId))
      .sort(compareDiagnosticTests)
      .map(enrichDiagnosticTest);
  },

  createDiagnosticTest(params: {
    doctorUserId: number;
    folderId: number;
    catalogueNumber: string;
    testName: string;
    category: DiagnosticTestCategory;
    status?: DiagnosticTestStatus;
    orderedAt?: string;
    resultDate?: string;
    resultSummary?: string;
    abnormalFlag?: boolean;
  }): ActionResult<DiagnosticTest> {
    const folder = patientFolderDao.findById(params.folderId);
    if (!folder || folder.specialistOncologistId !== params.doctorUserId) {
      return { ok: false, error: 'You can only order diagnostics for your assigned patient folders.' };
    }
    const catalogueNumber = params.catalogueNumber.trim().toUpperCase();
    const testName = params.testName.trim();
    if (!catalogueNumber || !testName) {
      return { ok: false, error: 'Catalogue number and test name are required.' };
    }
    if (!getEnumValues(DiagnosticTestCategory).includes(params.category)) {
      return { ok: false, error: 'Please select a valid test category.' };
    }
    const status =
      params.status && getEnumValues(DiagnosticTestStatus).includes(params.status)
        ? params.status
        : DiagnosticTestStatus.ORDERED;
    const orderedAt = params.orderedAt?.trim() || new Date().toISOString().slice(0, 10);
    const resultDate = (params.resultDate ?? '').trim();
    if (resultDate && !isValidDateString(resultDate)) {
      return { ok: false, error: 'Result date must use YYYY-MM-DD format.' };
    }
    const abnormalFlag = Boolean(params.abnormalFlag) || status === DiagnosticTestStatus.FLAGGED;

    const test = diagnosticTestDao.save({
      patientFolderId: folder.id,
      orderedByDoctorId: params.doctorUserId,
      catalogueNumber,
      testName,
      category: params.category,
      status,
      orderedAt,
      resultDate,
      resultSummary: (params.resultSummary ?? '').trim(),
      abnormalFlag,
    });
    syncFolderOutsideTests(folder.id);
    return {
      ok: true,
      message: `Ordered ${catalogueNumber} (${testName}).`,
      data: test,
    };
  },

  updateDiagnosticTest(params: {
    doctorUserId: number;
    testId: number;
    status: DiagnosticTestStatus;
    resultDate: string;
    resultSummary: string;
    abnormalFlag: boolean;
  }): ActionResult<DiagnosticTest> {
    const test = diagnosticTestDao.findById(params.testId);
    if (!test) {
      return { ok: false, error: 'Diagnostic test not found.' };
    }
    const folder = patientFolderDao.findById(test.patientFolderId);
    if (!folder || folder.specialistOncologistId !== params.doctorUserId) {
      return { ok: false, error: 'Only the assigned oncologist can update this diagnostic result.' };
    }
    if (!getEnumValues(DiagnosticTestStatus).includes(params.status)) {
      return { ok: false, error: 'Invalid diagnostic test status.' };
    }
    const resultDate = params.resultDate.trim();
    if (resultDate && !isValidDateString(resultDate)) {
      return { ok: false, error: 'Result date must use YYYY-MM-DD format.' };
    }
    const abnormalFlag = params.abnormalFlag || params.status === DiagnosticTestStatus.FLAGGED;
    const effectiveStatus =
      abnormalFlag && params.status === DiagnosticTestStatus.COMPLETED
        ? DiagnosticTestStatus.FLAGGED
        : params.status;
    const effectiveResultDate =
      resultDate ||
      (effectiveStatus === DiagnosticTestStatus.COMPLETED || effectiveStatus === DiagnosticTestStatus.FLAGGED
        ? new Date().toISOString().slice(0, 10)
        : '');

    const updated = diagnosticTestDao.save({
      ...test,
      status: effectiveStatus,
      resultDate: effectiveResultDate,
      resultSummary: params.resultSummary.trim(),
      abnormalFlag,
    });
    return { ok: true, message: `Updated ${test.catalogueNumber}.`, data: updated };
  },

  deleteDiagnosticTest(doctorUserId: number, testId: number): ActionResult {
    const test = diagnosticTestDao.findById(testId);
    if (!test) {
      return { ok: false, error: 'Diagnostic test not found.' };
    }
    const folder = patientFolderDao.findById(test.patientFolderId);
    if (!folder || folder.specialistOncologistId !== doctorUserId) {
      return { ok: false, error: 'Only the assigned oncologist can remove this diagnostic test.' };
    }
    diagnosticTestDao.delete(test.id);
    syncFolderOutsideTests(folder.id);
    return { ok: true, message: `Removed diagnostic test ${test.catalogueNumber}.` };
  },

  listSurgicalCasesForDoctor(userId: number): EnrichedSurgicalCase[] {
    const user = userDao.findById(userId);
    if (!user) return [];
    if (user.doctorKind === 'SURGEON') {
      return surgicalCaseDao
        .findBySurgeonId(user.id)
        .sort(compareSurgicalCases)
        .map(enrichSurgicalCase);
    }
    const folderIds = new Set(
      patientFolderDao.findPatientFoldersByOncologist(user.id).map((f) => f.id)
    );
    return surgicalCaseDao
      .listAll()
      .filter((c) => folderIds.has(c.patientFolderId) || c.referringOncologistId === user.id)
      .sort(compareSurgicalCases)
      .map(enrichSurgicalCase);
  },

  getSurgicalCaseDetail(
    userId: number,
    caseId: number
  ): {
    surgicalCase: EnrichedSurgicalCase;
    folder: EnrichedPatientFolder | null;
    diagnosticTests: EnrichedDiagnosticTest[];
    canEditClinical: boolean;
  } | null {
    const sc = surgicalCaseDao.findById(caseId);
    if (!sc) return null;
    const rawFolder = patientFolderDao.findById(sc.patientFolderId);
    const isAssignedSurgeon = sc.surgeonId === userId;
    const isOwningOncologist =
      sc.referringOncologistId === userId || rawFolder?.specialistOncologistId === userId;
    if (!isAssignedSurgeon && !isOwningOncologist) return null;
    const diagnosticTests = rawFolder
      ? diagnosticTestDao
          .findByFolderId(rawFolder.id)
          .sort(compareDiagnosticTests)
          .map(enrichDiagnosticTest)
      : [];
    return {
      surgicalCase: enrichSurgicalCase(sc),
      folder: rawFolder ? enrichFolder(rawFolder) : null,
      diagnosticTests,
      canEditClinical: isAssignedSurgeon,
    };
  },

  createSurgicalReferral(params: {
    referringOncologistId: number;
    folderId: number;
    surgeonId: number;
    procedureName: string;
    referralReason: string;
    scheduledDate?: string;
    operatingRoom?: string;
    preOpNotes?: string;
    postOpNotes?: string;
    status?: SurgicalCaseStatus;
    createdAt?: string;
  }): ActionResult<SurgicalCase> {
    const folder = patientFolderDao.findById(params.folderId);
    if (!folder || folder.specialistOncologistId !== params.referringOncologistId) {
      return { ok: false, error: 'You can only refer patients from your assigned folders.' };
    }
    const surgeon = userDao.findSurgeonById(params.surgeonId);
    if (!surgeon) {
      return { ok: false, error: 'Please select a valid surgeon.' };
    }
    const procedureName = params.procedureName.trim();
    const referralReason = params.referralReason.trim();
    if (!procedureName || !referralReason) {
      return { ok: false, error: 'Procedure name and referral reason are required.' };
    }
    const scheduledDate = (params.scheduledDate ?? '').trim();
    if (scheduledDate && !isValidDateString(scheduledDate)) {
      return { ok: false, error: 'Scheduled date must use YYYY-MM-DD format.' };
    }
    const status =
      params.status && getEnumValues(SurgicalCaseStatus).includes(params.status)
        ? params.status
        : scheduledDate
          ? SurgicalCaseStatus.SCHEDULED
          : SurgicalCaseStatus.REFERRED;

    const sc = surgicalCaseDao.save({
      patientFolderId: folder.id,
      referringOncologistId: params.referringOncologistId,
      surgeonId: surgeon.id,
      procedureName,
      scheduledDate,
      operatingRoom: (params.operatingRoom ?? '').trim(),
      referralReason,
      preOpNotes: (params.preOpNotes ?? '').trim(),
      postOpNotes: (params.postOpNotes ?? '').trim(),
      status,
      createdAt: params.createdAt?.trim() || new Date().toISOString().slice(0, 10),
    });

    return {
      ok: true,
      message: `Referred "${procedureName}" to Dr. ${surgeon.name} ${surgeon.surname}.`,
      data: sc,
    };
  },

  updateSurgicalCase(params: {
    userId: number;
    caseId: number;
    status: SurgicalCaseStatus;
    scheduledDate: string;
    operatingRoom: string;
    preOpNotes: string;
    postOpNotes: string;
  }): ActionResult<SurgicalCase> {
    const sc = surgicalCaseDao.findById(params.caseId);
    if (!sc) {
      return { ok: false, error: 'Surgical case not found.' };
    }
    if (sc.surgeonId !== params.userId) {
      return { ok: false, error: 'Only the assigned surgeon can update this surgical case.' };
    }
    if (!getEnumValues(SurgicalCaseStatus).includes(params.status)) {
      return { ok: false, error: 'Invalid surgical case status.' };
    }
    const scheduledDate = params.scheduledDate.trim();
    const operatingRoom = params.operatingRoom.trim();
    if (scheduledDate && !isValidDateString(scheduledDate)) {
      return { ok: false, error: 'Please provide a valid procedure date.' };
    }
    if (params.status === SurgicalCaseStatus.SCHEDULED && !scheduledDate) {
      return { ok: false, error: 'Please set a procedure date before marking a case as Scheduled.' };
    }
    if (params.status === SurgicalCaseStatus.SCHEDULED && scheduledDate && operatingRoom) {
      const conflict = surgicalCaseDao.listAll().some(
        (other) =>
          other.id !== sc.id &&
          other.status === SurgicalCaseStatus.SCHEDULED &&
          other.scheduledDate === scheduledDate &&
          other.operatingRoom.toLowerCase() === operatingRoom.toLowerCase()
      );
      if (conflict) {
        return {
          ok: false,
          error: `${operatingRoom} is already booked for another scheduled surgery on ${scheduledDate}.`,
        };
      }
    }

    const updated = surgicalCaseDao.save({
      ...sc,
      status: params.status,
      scheduledDate,
      operatingRoom,
      preOpNotes: params.preOpNotes.trim(),
      postOpNotes: params.postOpNotes.trim(),
    });
    return { ok: true, message: `Updated surgical case #${sc.id}.`, data: updated };
  },

  deleteSurgicalCase(userId: number, caseId: number): ActionResult {
    const sc = surgicalCaseDao.findById(caseId);
    if (!sc) {
      return { ok: false, error: 'Surgical case not found.' };
    }
    const rawFolder = patientFolderDao.findById(sc.patientFolderId);
    if (
      sc.surgeonId !== userId &&
      sc.referringOncologistId !== userId &&
      rawFolder?.specialistOncologistId !== userId
    ) {
      return { ok: false, error: 'You are not authorized to remove this surgical case.' };
    }
    surgicalCaseDao.delete(caseId);
    return { ok: true, message: `Surgical case #${caseId} removed.` };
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
    refillsTotal?: number;
    refillsUsed?: number;
    refillStatus?: RefillStatus;
    refillRequestedAt?: string;
    refillRequestNote?: string;
    safetyOverrideReason?: string;
    skipAutoQueue?: boolean;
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

    const patient = patientDao.getPatient(folder.patientIdCode);
    const safety = checkPrescriptionSafety(patient, medicine, folder.id);
    const overrideReason = (params.safetyOverrideReason ?? '').trim();
    if (safety.hasSevereAllergy && !overrideReason) {
      return {
        ok: false,
        error: `Safety Alert — ${safety.summary}. Choose a safer alternative or enter a clinical override reason to proceed.`,
      };
    }

    const refillsTotal = Math.max(0, Math.min(12, Math.floor(params.refillsTotal ?? 2)));
    const refillsUsed = Math.max(0, Math.min(refillsTotal, Math.floor(params.refillsUsed ?? 0)));
    const refillStatus =
      params.refillStatus && getEnumValues(RefillStatus).includes(params.refillStatus)
        ? params.refillStatus
        : RefillStatus.NONE;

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
      refillsTotal,
      refillsUsed,
      refillStatus,
      refillRequestedAt: (params.refillRequestedAt ?? '').trim(),
      refillRequestNote: (params.refillRequestNote ?? '').trim(),
      dispensingStatus: status === PrescriptionStatus.ACTIVE ? DispensingStatus.PENDING : DispensingStatus.DISPENSED,
      safetyAlertSummary: safety.summary,
      safetyOverrideReason: overrideReason,
    });

    if (status === PrescriptionStatus.ACTIVE && !params.skipAutoQueue) {
      dispensingDao.save({
        prescriptionId: rx.id,
        patientFolderId: folder.id,
        medicineId: medicine.id,
        quantity: 1,
        status: DispensingStatus.PENDING,
        lotNumber: medicine.lotNumber,
        dispensedByUsername: '',
        dispensedAt: '',
        notes: safety.summary ? `Verify safety note: ${safety.summary}` : 'New prescription queued for dispensing.',
        createdAt: prescribedAt,
      });
    }

    const cautionNote = safety.summary ? ` (Safety note: ${safety.summary})` : '';
    return {
      ok: true,
      message: `Prescribed ${medicine.name} (${dosage}) to folder #${folder.id}.${cautionNote}`,
      data: rx,
    };
  },

  updatePrescription(params: {
    doctorUserId: number;
    prescriptionId: number;
    medicineId: number;
    dosage: string;
    frequency: string;
    duration: string;
    notes: string;
    status: PrescriptionStatus;
    refillsTotal: number;
    safetyOverrideReason?: string;
  }): ActionResult<Prescription> {
    const rx = prescriptionDao.findById(params.prescriptionId);
    if (!rx) {
      return { ok: false, error: 'Prescription not found.' };
    }
    const folder = patientFolderDao.findById(rx.patientFolderId);
    if (!folder || folder.specialistOncologistId !== params.doctorUserId) {
      return { ok: false, error: 'You are not authorized to edit this prescription.' };
    }
    const medicine = medicineDao.findById(params.medicineId);
    if (!medicine) {
      return { ok: false, error: 'Please select a valid medicine.' };
    }
    const dosage = params.dosage.trim();
    const frequency = params.frequency.trim();
    const duration = params.duration.trim();
    if (!dosage || !frequency || !duration) {
      return { ok: false, error: 'Dosage, frequency, and duration are required.' };
    }
    if (!getEnumValues(PrescriptionStatus).includes(params.status)) {
      return { ok: false, error: 'Invalid prescription status.' };
    }
    if (!Number.isFinite(params.refillsTotal) || params.refillsTotal < 0 || params.refillsTotal > 12) {
      return { ok: false, error: 'Allowed refills must be between 0 and 12.' };
    }
    const nextRefillsTotal = Math.floor(params.refillsTotal);
    if (nextRefillsTotal < rx.refillsUsed) {
      return {
        ok: false,
        error: `Allowed refills cannot be less than refills already used (${rx.refillsUsed}).`,
      };
    }

    const patient = patientDao.getPatient(folder.patientIdCode);
    const safety = checkPrescriptionSafety(patient, medicine, folder.id, rx.id);
    const overrideReason = (params.safetyOverrideReason ?? rx.safetyOverrideReason ?? '').trim();
    if (safety.hasSevereAllergy && params.status === PrescriptionStatus.ACTIVE && !overrideReason) {
      return {
        ok: false,
        error: `Safety Alert — ${safety.summary}. Choose a safer alternative or enter a clinical override reason.`,
      };
    }

    const updated = prescriptionDao.save({
      ...rx,
      medicineId: medicine.id,
      dosage,
      frequency,
      duration,
      notes: params.notes.trim(),
      status: params.status,
      refillsTotal: nextRefillsTotal,
      safetyAlertSummary: safety.summary,
      safetyOverrideReason: overrideReason,
    });
    return {
      ok: true,
      message: `Updated prescription #${rx.id} (${medicine.name}, ${dosage}).`,
      data: updated,
    };
  },

  respondToRefillRequest(params: {
    doctorUserId: number;
    prescriptionId: number;
    decision: 'APPROVE' | 'DENY' | 'CLEAR';
    note?: string;
  }): ActionResult<Prescription> {
    const rx = prescriptionDao.findById(params.prescriptionId);
    if (!rx) {
      return { ok: false, error: 'Prescription not found.' };
    }
    const folder = patientFolderDao.findById(rx.patientFolderId);
    if (!folder || folder.specialistOncologistId !== params.doctorUserId) {
      return { ok: false, error: 'Only the assigned oncologist can manage refill requests.' };
    }
    const medicine = medicineDao.findById(rx.medicineId);
    const label = medicine ? medicine.name : `Prescription #${rx.id}`;

    if (params.decision === 'APPROVE') {
      if (rx.status !== PrescriptionStatus.ACTIVE) {
        return { ok: false, error: 'Cannot approve a refill for an inactive prescription.' };
      }
      if (rx.refillsUsed >= rx.refillsTotal) {
        return { ok: false, error: `No refills remaining for ${label}. Edit allowed refills to renew.` };
      }
      const nextUsed = rx.refillsUsed + 1;
      const updated = prescriptionDao.save({
        ...rx,
        refillsUsed: nextUsed,
        refillStatus: RefillStatus.APPROVED,
        dispensingStatus: DispensingStatus.PENDING,
        refillRequestNote: (params.note ?? '').trim() || `Refill approved (${rx.refillsTotal - nextUsed} remaining).`,
      });
      if (medicine) {
        dispensingDao.save({
          prescriptionId: rx.id,
          patientFolderId: rx.patientFolderId,
          medicineId: medicine.id,
          quantity: 1,
          status: DispensingStatus.PENDING,
          lotNumber: medicine.lotNumber,
          dispensedByUsername: '',
          dispensedAt: '',
          notes: `Approved refill #${nextUsed} queued for pharmacy.`,
          createdAt: new Date().toISOString().slice(0, 10),
        });
      }
      return {
        ok: true,
        message: `Approved refill for ${label} and queued for pharmacy dispensing. ${rx.refillsTotal - nextUsed} refill(s) remaining.`,
        data: updated,
      };
    }

    if (params.decision === 'DENY') {
      const updated = prescriptionDao.save({
        ...rx,
        refillStatus: RefillStatus.DENIED,
        refillRequestNote: (params.note ?? '').trim() || 'Refill denied by oncologist.',
      });
      return { ok: true, message: `Denied refill request for ${label}.`, data: updated };
    }

    const updated = prescriptionDao.save({
      ...rx,
      refillStatus: RefillStatus.NONE,
      refillRequestedAt: '',
      refillRequestNote: '',
    });
    return { ok: true, message: `Cleared refill status for ${label}.`, data: updated };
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
    dispensingDao.deleteByPrescription(rx.id);
    prescriptionDao.delete(rx.id);
    return { ok: true, message: `Prescription #${rx.id} removed.` };
  },
};
