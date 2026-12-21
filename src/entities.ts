export enum UserRole {
  ROLE_DOCTOR = 'ROLE_DOCTOR',
  ROLE_ADMIN = 'ROLE_ADMIN',
  ROLE_RECEPTIONIST = 'ROLE_RECEPTIONIST',
}

export enum LevelOfCareer {
  LEVEL_OF_CAREER_STUDENT = 'LEVEL_OF_CAREER_STUDENT',
  LEVEL_OF_CAREER_PHYSICIAN = 'LEVEL_OF_CAREER_PHYSICIAN',
  LEVEL_OF_CAREER_FELLOW = 'LEVEL_OF_CAREER_FELLOW',
  LEVEL_OF_CAREER_SPECIALIST = 'LEVEL_OF_CAREER_SPECIALIST',
}

export enum OncologistType {
  DOCTOR_TYPE_MEDICAL = 'DOCTOR_TYPE_MEDICAL',
  DOCTOR_TYPE_RADIATION = 'DOCTOR_TYPE_RADIATION',
  DOCTOR_TYPE_SURGICAL = 'DOCTOR_TYPE_SURGICAL',
  DOCTOR_TYPE_GYNECOLOGIC = 'DOCTOR_TYPE_GYNECOLOGIC',
  DOCTOR_TYPE_PEDIATRIC = 'DOCTOR_TYPE_PEDIATRIC',
  HERMATOLOGIST = 'HERMATOLOGIST',
}

export enum SurgeonType {
  SURGEON_TYPE_GENERAL = 'SURGEON_TYPE_GENERAL',
  SURGEON_TYPE_PEDIATRIC = 'SURGEON_TYPE_PEDIATRIC',
  SURGEON_TYPE_CARDIOTHORACIC = 'SURGEON_TYPE_CARDIOTHORACIC',
  SURGEON_TYPE_NEUROSURGERY = 'SURGEON_TYPE_NEUROSURGERY',
  SURGEON_TYPE_ORAL_AND_MAXILLOFACIAL = 'SURGEON_TYPE_ORAL_AND_MAXILLOFACIAL',
  SURGEON_TYPE_UROLOGY = 'SURGEON_TYPE_UROLOGY',
}

export enum PrescriptionStatus {
  ACTIVE = 'ACTIVE',
  COMPLETED = 'COMPLETED',
  DISCONTINUED = 'DISCONTINUED',
}

export enum RefillStatus {
  NONE = 'NONE',
  REQUESTED = 'REQUESTED',
  APPROVED = 'APPROVED',
  DENIED = 'DENIED',
}

export enum StockStatus {
  IN_STOCK = 'IN_STOCK',
  LOW_STOCK = 'LOW_STOCK',
  OUT_OF_STOCK = 'OUT_OF_STOCK',
}

export enum DispensingStatus {
  PENDING = 'PENDING',
  READY = 'READY',
  DISPENSED = 'DISPENSED',
  ON_HOLD = 'ON_HOLD',
}

export enum AllergySeverity {
  MILD = 'MILD',
  MODERATE = 'MODERATE',
  SEVERE = 'SEVERE',
}

export interface PatientAllergy {
  substance: string;
  reaction: string;
  severity: AllergySeverity;
}

export enum AppointmentStatus {
  SCHEDULED = 'SCHEDULED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  NO_SHOW = 'NO_SHOW',
}

export enum AppointmentType {
  INITIAL_CONSULTATION = 'INITIAL_CONSULTATION',
  FOLLOW_UP = 'FOLLOW_UP',
  INFUSION_SESSION = 'INFUSION_SESSION',
  LAB_REVIEW = 'LAB_REVIEW',
  POST_OP_CHECK = 'POST_OP_CHECK',
}

export interface User {
  id: number;
  username: string;
  passwordHash: string;
  userRole: UserRole;
  doctorKind?: 'ONCOLOGIST' | 'SURGEON';
}

export interface Doctor extends User {
  name: string;
  surname: string;
  profId: string;
}

export interface Oncologist extends Doctor {
  doctorKind: 'ONCOLOGIST';
  oncologistType: OncologistType;
  levelOfCareer: LevelOfCareer;
}

export interface Surgeon extends Doctor {
  doctorKind: 'SURGEON';
  surgeonType: SurgeonType;
}

export interface NationalInsurance {
  type: 'NATIONAL';
  insuranceCode: string;
  patientIdCode: string;
}

export interface PrivateInsurance {
  type: 'PRIVATE';
  insuranceCode: string;
  companyName: string;
  patientIdCode: string;
}

export type Insurance = NationalInsurance | PrivateInsurance;

export interface Medicine {
  id: number;
  name: string;
  pharmCompany: string;
  sku: string;
  stockQty: number;
  reorderLevel: number;
  unitLabel: string;
  lotNumber: string;
  expiryDate: string;
  contraindications: string[];
}

export interface Patient {
  idCode: string;
  name: string;
  surname: string;
  birthDate: string;
  insurance: Insurance;
  patientFolderId: number | null;
  allergies: PatientAllergy[];
}

export interface PatientFolder {
  id: number;
  specialistOncologistId: number | null;
  firstVisitDate: string;
  patientIdCode: string;
  patientAnamnesis: string;
  outsideTestsByCatalogueNumber: string[];
}

export interface Prescription {
  id: number;
  patientFolderId: number;
  medicineId: number;
  prescribedByDoctorId: number;
  dosage: string;
  frequency: string;
  duration: string;
  notes: string;
  status: PrescriptionStatus;
  prescribedAt: string;
  refillsTotal: number;
  refillsUsed: number;
  refillStatus: RefillStatus;
  refillRequestedAt: string;
  refillRequestNote: string;
  dispensingStatus: DispensingStatus;
  safetyAlertSummary: string;
  safetyOverrideReason: string;
}

export interface DispensingRecord {
  id: number;
  prescriptionId: number;
  patientFolderId: number;
  medicineId: number;
  quantity: number;
  status: DispensingStatus;
  lotNumber: string;
  dispensedByUsername: string;
  dispensedAt: string;
  notes: string;
  createdAt: string;
}

export interface Appointment {
  id: number;
  patientFolderId: number;
  doctorId: number;
  scheduledDate: string;
  scheduledTime: string;
  type: AppointmentType;
  reason: string;
  visitNotes: string;
  status: AppointmentStatus;
  createdByUserId: number;
}

export enum SurgicalCaseStatus {
  REFERRED = 'REFERRED',
  PRE_OP = 'PRE_OP',
  SCHEDULED = 'SCHEDULED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export interface SurgicalCase {
  id: number;
  patientFolderId: number;
  referringOncologistId: number;
  surgeonId: number;
  procedureName: string;
  scheduledDate: string;
  operatingRoom: string;
  referralReason: string;
  preOpNotes: string;
  postOpNotes: string;
  status: SurgicalCaseStatus;
  createdAt: string;
}

export enum DiagnosticTestCategory {
  LAB = 'LAB',
  IMAGING = 'IMAGING',
  PATHOLOGY = 'PATHOLOGY',
  MOLECULAR = 'MOLECULAR',
}

export enum DiagnosticTestStatus {
  ORDERED = 'ORDERED',
  PENDING_REVIEW = 'PENDING_REVIEW',
  COMPLETED = 'COMPLETED',
  FLAGGED = 'FLAGGED',
  CANCELLED = 'CANCELLED',
}

export interface DiagnosticTest {
  id: number;
  patientFolderId: number;
  orderedByDoctorId: number;
  catalogueNumber: string;
  testName: string;
  category: DiagnosticTestCategory;
  status: DiagnosticTestStatus;
  orderedAt: string;
  resultDate: string;
  resultSummary: string;
  abnormalFlag: boolean;
}

export enum BillingCategory {
  CONSULTATION = 'CONSULTATION',
  INFUSION = 'INFUSION',
  DIAGNOSTICS = 'DIAGNOSTICS',
  SURGERY = 'SURGERY',
  PHARMACY = 'PHARMACY',
}

export enum ClaimStatus {
  DRAFT = 'DRAFT',
  SUBMITTED = 'SUBMITTED',
  APPROVED = 'APPROVED',
  PAID = 'PAID',
  DENIED = 'DENIED',
}

export interface BillingClaim {
  id: number;
  claimNumber: string;
  patientFolderId: number;
  serviceDate: string;
  category: BillingCategory;
  description: string;
  amountCents: number;
  insuranceCoveredCents: number;
  patientResponsibilityCents: number;
  payerLabel: string;
  status: ClaimStatus;
  submittedDate: string;
  resolvedDate: string;
  notes: string;
  createdByUserId: number;
}

export enum WardType {
  ONCOLOGY = 'ONCOLOGY',
  SURGICAL = 'SURGICAL',
  ICU = 'ICU',
  INFUSION_DAY = 'INFUSION_DAY',
}

export enum BedStatus {
  AVAILABLE = 'AVAILABLE',
  OCCUPIED = 'OCCUPIED',
  CLEANING = 'CLEANING',
  MAINTENANCE = 'MAINTENANCE',
}

export enum AdmissionStatus {
  ADMITTED = 'ADMITTED',
  DISCHARGED = 'DISCHARGED',
}

export interface HospitalBed {
  id: number;
  bedCode: string;
  ward: WardType;
  roomNumber: string;
  status: BedStatus;
  currentAdmissionId: number | null;
  notes: string;
}

export interface InpatientAdmission {
  id: number;
  admissionNumber: string;
  patientFolderId: number;
  bedId: number;
  attendingDoctorId: number;
  admittedAt: string;
  expectedDischargeDate: string;
  dischargedAt: string;
  status: AdmissionStatus;
  admittingDiagnosis: string;
  wardNotes: string;
  dischargeSummary: string;
  dischargeInstructions: string;
  dischargeMedications: string;
  followUpPlan: string;
}

export enum AuditCategory {
  AUTH = 'AUTH',
  ADMIN = 'ADMIN',
  PATIENT = 'PATIENT',
  APPOINTMENT = 'APPOINTMENT',
  CLINICAL = 'CLINICAL',
  DIAGNOSTICS = 'DIAGNOSTICS',
  PRESCRIPTION = 'PRESCRIPTION',
  SURGERY = 'SURGERY',
  MEDICINE = 'MEDICINE',
  BILLING = 'BILLING',
  INPATIENT = 'INPATIENT',
  PHARMACY = 'PHARMACY',
}

export interface AuditLogEntry {
  id: number;
  timestamp: string;
  actorUserId: number | null;
  actorUsername: string;
  actorRole: string;
  category: AuditCategory;
  action: string;
  summary: string;
  targetLabel: string;
}

export type SafeUser = Omit<User, 'passwordHash'>;
export type SafeOncologist = Omit<Oncologist, 'passwordHash'>;
export type SafeSurgeon = Omit<Surgeon, 'passwordHash'>;

export function toSafeUser(user: User): SafeUser {
  const { passwordHash: _, ...rest } = user;
  return rest;
}

export function isOncologist(user: User): user is Oncologist {
  return user.doctorKind === 'ONCOLOGIST';
}

export function isSurgeon(user: User): user is Surgeon {
  return user.doctorKind === 'SURGEON';
}

export function formatEnumLabel(value: string): string {
  const cleaned = value
    .replace(/^ROLE_/, '')
    .replace(/^LEVEL_OF_CAREER_/, '')
    .replace(/^DOCTOR_TYPE_/, '')
    .replace(/^SURGEON_TYPE_/, '');
  if (cleaned === 'HERMATOLOGIST') return 'Hematologist';
  if (cleaned === 'NO_SHOW') return 'No Show';
  if (cleaned === 'PRE_OP') return 'Pre-Op';
  if (cleaned === 'PENDING_REVIEW') return 'Pending Review';
  if (cleaned === 'LAB') return 'Lab';
  if (cleaned === 'ICU') return 'ICU';
  if (cleaned === 'INFUSION_DAY') return 'Infusion Day';
  if (cleaned === 'IN_STOCK') return 'In Stock';
  if (cleaned === 'LOW_STOCK') return 'Low Stock';
  if (cleaned === 'OUT_OF_STOCK') return 'Out of Stock';
  if (cleaned === 'ON_HOLD') return 'On Hold';
  return cleaned
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
