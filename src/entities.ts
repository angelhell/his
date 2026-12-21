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
}

export interface Patient {
  idCode: string;
  name: string;
  surname: string;
  birthDate: string;
  insurance: Insurance;
  patientFolderId: number | null;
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
  return cleaned
    .toLowerCase()
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
