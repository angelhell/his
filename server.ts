import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import {
  AppointmentStatus,
  AppointmentType,
  formatEnumLabel,
  LevelOfCareer,
  Oncologist,
  OncologistType,
  PrescriptionStatus,
  Surgeon,
  SurgeonType,
  UserRole,
} from './src/entities.js';
import {
  adminController,
  doctorController,
  getEnumValues,
  receptionistController,
  userController,
} from './src/controllers.js';
import { userDao } from './src/store.js';
import { DEMO_ACCOUNTS, seedDemoData } from './src/seed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const projectRoot = path.basename(__dirname) === 'dist'
  ? path.join(__dirname, '..')
  : __dirname;

const viewsDir = path.join(projectRoot, 'views');
const publicDir = path.join(projectRoot, 'public');

const SESSION_COOKIE = 'his_session';
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

interface SessionData {
  userId: number;
  username: string;
  displayName: string;
  userRole: UserRole;
  doctorKind?: 'ONCOLOGIST' | 'SURGEON';
}

const sessions = new Map<string, SessionData>();

const app = express();
app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', viewsDir);

app.use(express.static(publicDir));
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser(process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex')));

// Expose formatting helpers and enum lists to all EJS views
app.locals.formatEnumLabel = formatEnumLabel;
app.locals.prescriptionStatuses = getEnumValues(PrescriptionStatus);
app.locals.appointmentStatuses = getEnumValues(AppointmentStatus);
app.locals.appointmentTypes = getEnumValues(AppointmentType);

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  return req.secure || proto === 'https' || (Array.isArray(proto) && proto[0] === 'https');
}

function getSession(req: Request): SessionData | null {
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token !== 'string' || !token) return null;
  return sessions.get(token) ?? null;
}

function createSession(req: Request, res: Response, data: SessionData): void {
  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, data);
  const secure = isHttpsRequest(req);
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    path: '/',
    maxAge: 1000 * 60 * 60 * 8,
  });
}

function clearSession(req: Request, res: Response): void {
  const token = req.cookies?.[SESSION_COOKIE];
  if (typeof token === 'string' && token) {
    sessions.delete(token);
  }
  const secure = isHttpsRequest(req);
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    secure,
    sameSite: secure ? 'none' : 'lax',
    path: '/',
  });
}

function redirectForRole(role: UserRole): string {
  switch (role) {
    case UserRole.ROLE_ADMIN:
      return '/admin';
    case UserRole.ROLE_RECEPTIONIST:
      return '/receptionist';
    case UserRole.ROLE_DOCTOR:
      return '/doctor';
  }
}

function requireRole(role: UserRole) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const session = getSession(req);
    if (!session) {
      res.redirect('/?error=' + encodeURIComponent('Please sign in to continue.'));
      return;
    }
    if (session.userRole !== role) {
      res.status(403).redirect(
        redirectForRole(session.userRole) +
          '?error=' +
          encodeURIComponent('You do not have access to that section.')
      );
      return;
    }
    next();
  };
}

function getFlash(req: Request): { message: string | null; error: string | null } {
  return {
    message: typeof req.query.message === 'string' ? req.query.message : null,
    error: typeof req.query.error === 'string' ? req.query.error : null,
  };
}

function redirectWithFlash(res: Response, target: string, flash: { message?: string; error?: string }): void {
  const params = new URLSearchParams();
  if (flash.message) params.set('message', flash.message);
  if (flash.error) params.set('error', flash.error);
  const qs = params.toString();
  const [basePath, hash] = target.split('#');
  const sep = basePath.includes('?') ? '&' : '?';
  const url = qs ? `${basePath}${sep}${qs}` : basePath;
  res.redirect(hash ? `${url}#${hash}` : url);
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'HospitalApp' });
});

app.get('/', (req: Request, res: Response) => {
  const session = getSession(req);
  if (session) {
    res.redirect(redirectForRole(session.userRole));
    return;
  }
  res.render('index', {
    title: 'HospitalApp — Sign In',
    session: null,
    flash: getFlash(req),
    roles: getEnumValues(UserRole),
    demoAccounts: DEMO_ACCOUNTS,
  });
});

app.post('/login', async (req: Request, res: Response) => {
  const username = typeof req.body.username === 'string' ? req.body.username : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const expectedRoleRaw = typeof req.body.role === 'string' ? req.body.role : '';
  const expectedRole = getEnumValues(UserRole).includes(expectedRoleRaw)
    ? (expectedRoleRaw as UserRole)
    : undefined;

  const result = await userController.login(username, password, expectedRole);
  if (!result.ok || !result.data) {
    redirectWithFlash(res, '/', { error: !result.ok ? result.error : 'Login failed.' });
    return;
  }

  const fullUser = userDao.findById(result.data.id);
  const displayName =
    fullUser && 'name' in fullUser && 'surname' in fullUser
      ? `Dr. ${(fullUser as Oncologist | Surgeon).name} ${(fullUser as Oncologist | Surgeon).surname}`
      : result.data.username;

  createSession(req, res, {
    userId: result.data.id,
    username: result.data.username,
    displayName,
    userRole: result.data.userRole,
    doctorKind: result.data.doctorKind,
  });
  res.redirect(redirectForRole(result.data.userRole));
});

app.post('/logout', (req: Request, res: Response) => {
  clearSession(req, res);
  redirectWithFlash(res, '/', { message: 'Signed out.' });
});

// Public registration is restricted to Receptionist and Doctor roles only.
app.get('/register', (req: Request, res: Response) => {
  const session = getSession(req);
  if (session) {
    res.redirect(redirectForRole(session.userRole));
    return;
  }
  res.render('register', {
    title: 'Staff Registration — HospitalApp',
    session: null,
    flash: getFlash(req),
    publicRoles: [UserRole.ROLE_RECEPTIONIST, UserRole.ROLE_DOCTOR],
  });
});

app.post('/register', async (req: Request, res: Response) => {
  const username = typeof req.body.username === 'string' ? req.body.username : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const userRole = (typeof req.body.userRole === 'string' ? req.body.userRole : '') as UserRole;

  const result = await userController.register(username, password, userRole, {
    allowAdmin: false,
  });
  if (!result.ok) {
    redirectWithFlash(res, '/register', { error: result.error });
    return;
  }
  redirectWithFlash(res, '/', { message: result.message });
});

// --- Admin Console ---
app.get('/admin', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const tabRaw = typeof req.query.tab === 'string' ? req.query.tab : 'specialists';
  const activeTab = ['specialists', 'folders', 'staff'].includes(tabRaw) ? tabRaw : 'specialists';

  res.render('admin', {
    title: 'Admin Console — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: activeTab,
    activeTab,
    breadcrumbs: [
      { label: 'HospitalApp', href: '/admin' },
      { label: 'Admin Console' },
      { label: activeTab === 'folders' ? 'Patient Folders' : activeTab === 'staff' ? 'Staff & Access' : 'Specialists' },
    ],
    topbarAction:
      activeTab === 'staff'
        ? null
        : { label: 'Manage Staff', href: '/admin?tab=staff' },
    oncologists: adminController.listOncologists(),
    surgeons: adminController.listSurgeons(),
    patientFolders: adminController.listPatientFolders(),
    users: adminController.listUsers(),
    allRoles: getEnumValues(UserRole),
    oncologistTypes: getEnumValues(OncologistType),
    surgeonTypes: getEnumValues(SurgeonType),
    levelsOfCareer: getEnumValues(LevelOfCareer),
  });
});

app.post('/admin/oncologists', requireRole(UserRole.ROLE_ADMIN), async (req: Request, res: Response) => {
  const result = await adminController.addNewOncologist({
    username: String(req.body.username ?? ''),
    password: String(req.body.password ?? ''),
    name: String(req.body.name ?? ''),
    surname: String(req.body.surname ?? ''),
    profId: String(req.body.profId ?? ''),
    oncologistType: String(req.body.oncologistType ?? '') as OncologistType,
    levelOfCareer: String(req.body.levelOfCareer ?? '') as LevelOfCareer,
  });
  redirectWithFlash(
    res,
    '/admin?tab=specialists',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/admin/surgeons', requireRole(UserRole.ROLE_ADMIN), async (req: Request, res: Response) => {
  const result = await adminController.addNewSurgeon({
    username: String(req.body.username ?? ''),
    password: String(req.body.password ?? ''),
    name: String(req.body.name ?? ''),
    surname: String(req.body.surname ?? ''),
    profId: String(req.body.profId ?? ''),
    surgeonType: String(req.body.surgeonType ?? '') as SurgeonType,
  });
  redirectWithFlash(
    res,
    '/admin?tab=specialists',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/admin/staff', requireRole(UserRole.ROLE_ADMIN), async (req: Request, res: Response) => {
  const result = await adminController.createStaffAccount({
    username: String(req.body.username ?? ''),
    password: String(req.body.password ?? ''),
    userRole: String(req.body.userRole ?? '') as UserRole,
  });
  redirectWithFlash(
    res,
    '/admin?tab=staff',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/admin/patient-folders/:id/reassign', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  const folderId = Number.parseInt(String(req.params.id), 10);
  const oncologistId = Number.parseInt(String(req.body.oncologistId ?? ''), 10);
  const result = adminController.reassignFolderOncologist(folderId, oncologistId);
  redirectWithFlash(
    res,
    '/admin?tab=folders',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/admin/patient-folders/:id/delete', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  const result = adminController.deletePatientFolder(id);
  redirectWithFlash(
    res,
    '/admin?tab=folders',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

// --- Receptionist Desk ---
app.get('/receptionist', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const patients = receptionistController.listPatients();
  const oncologists = receptionistController.listOncologists();
  res.render('receptionist', {
    title: 'Receptionist Desk — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: 'patients',
    breadcrumbs: [
      { label: 'HospitalApp', href: '/receptionist' },
      { label: 'Patients & Intake' },
    ],
    topbarAction: { label: 'Schedule Visit', href: '/receptionist/appointments#schedule-form' },
    patients,
    oncologists,
    activeFolderCount: patients.filter((p) => p.folder !== null).length,
    scheduledAppointmentCount: receptionistController.countScheduledAppointments(),
    activePrescriptionCount: receptionistController.countActivePrescriptions(),
  });
});

app.get('/receptionist/appointments', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const appointments = receptionistController.listAppointments();
  const patients = receptionistController.listPatients();
  const oncologists = receptionistController.listOncologists();
  const today = new Date().toISOString().slice(0, 10);

  res.render('receptionist-appointments', {
    title: 'Appointments — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: 'appointments',
    breadcrumbs: [
      { label: 'HospitalApp', href: '/receptionist' },
      { label: 'Appointments' },
    ],
    topbarAction: { label: 'Patients & Intake', href: '/receptionist' },
    appointments,
    folders: patients.filter((p) => p.folder !== null),
    oncologists,
    today,
    scheduledCount: appointments.filter((a) => a.status === AppointmentStatus.SCHEDULED).length,
    todayCount: appointments.filter(
      (a) => a.status === AppointmentStatus.SCHEDULED && a.scheduledDate === today
    ).length,
    completedCount: appointments.filter((a) => a.status === AppointmentStatus.COMPLETED).length,
    cancelledCount: appointments.filter(
      (a) => a.status === AppointmentStatus.CANCELLED || a.status === AppointmentStatus.NO_SHOW
    ).length,
  });
});

app.post('/receptionist/appointments', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const folderId = Number.parseInt(String(req.body.folderId ?? ''), 10);
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/receptionist')
      ? req.body.returnTo
      : '/receptionist/appointments';
  const result = receptionistController.createAppointment({
    createdByUserId: session.userId,
    folderId,
    scheduledDate: String(req.body.scheduledDate ?? ''),
    scheduledTime: String(req.body.scheduledTime ?? ''),
    type: String(req.body.type ?? '') as AppointmentType,
    reason: String(req.body.reason ?? ''),
  });
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.post('/receptionist/appointments/:id/status', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const appointmentId = Number.parseInt(String(req.params.id), 10);
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/receptionist')
      ? req.body.returnTo
      : '/receptionist/appointments';
  const result = receptionistController.updateAppointmentStatus(
    appointmentId,
    String(req.body.status ?? '') as AppointmentStatus
  );
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.post('/receptionist/appointments/:id/reschedule', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const appointmentId = Number.parseInt(String(req.params.id), 10);
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/receptionist')
      ? req.body.returnTo
      : '/receptionist/appointments';
  const result = receptionistController.rescheduleAppointment({
    appointmentId,
    scheduledDate: String(req.body.scheduledDate ?? ''),
    scheduledTime: String(req.body.scheduledTime ?? ''),
  });
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.post('/receptionist/appointments/:id/delete', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const appointmentId = Number.parseInt(String(req.params.id), 10);
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/receptionist')
      ? req.body.returnTo
      : '/receptionist/appointments';
  const result = receptionistController.deleteAppointment(appointmentId);
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.get('/receptionist/patients/:idCode', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const summary = receptionistController.getPatientSummary(String(req.params.idCode));
  if (!summary) {
    redirectWithFlash(res, '/receptionist', { error: 'Patient not found.' });
    return;
  }
  res.render('receptionist-patient', {
    title: `${summary.patient.name} ${summary.patient.surname} — HospitalApp`,
    session,
    flash: getFlash(req),
    activeNav: 'patients',
    breadcrumbs: [
      { label: 'HospitalApp', href: '/receptionist' },
      { label: 'Patients & Intake', href: '/receptionist' },
      { label: `${summary.patient.name} ${summary.patient.surname}` },
    ],
    topbarAction: { label: 'Back to Directory', href: '/receptionist' },
    summary,
    today: new Date().toISOString().slice(0, 10),
  });
});

app.post('/receptionist/patients/:idCode/edit', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const idCode = String(req.params.idCode);
  const insuranceType = req.body.insuranceType === 'PRIVATE' ? 'PRIVATE' : 'NATIONAL';
  const oncologistRaw = String(req.body.oncologistId ?? '').trim();
  const oncologistId = oncologistRaw ? Number.parseInt(oncologistRaw, 10) : undefined;
  const result = receptionistController.updatePatient({
    idCode,
    name: String(req.body.name ?? ''),
    surname: String(req.body.surname ?? ''),
    birthDate: String(req.body.birthDate ?? ''),
    insuranceType,
    insuranceCode: String(req.body.insuranceCode ?? ''),
    insuranceCompanyName: String(req.body.insuranceCompanyName ?? ''),
    firstVisitDate: String(req.body.firstVisitDate ?? ''),
    oncologistId,
  });
  redirectWithFlash(
    res,
    `/receptionist/patients/${encodeURIComponent(idCode)}`,
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/receptionist/patient-folders', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const insuranceType = req.body.insuranceType === 'PRIVATE' ? 'PRIVATE' : 'NATIONAL';
  const oncologistId = Number.parseInt(String(req.body.oncologistId ?? ''), 10);
  const result = receptionistController.openNewPatientFolder({
    patientIdCode: String(req.body.patientIdCode ?? ''),
    patientName: String(req.body.patientName ?? ''),
    patientSurname: String(req.body.patientSurname ?? ''),
    patientBirthDate: String(req.body.patientBirthDate ?? ''),
    insuranceType,
    patientInsuranceCode: String(req.body.patientInsuranceCode ?? ''),
    patientInsuranceCompanyName: String(req.body.patientInsuranceCompanyName ?? ''),
    patientFirstVisitDate: String(req.body.patientFirstVisitDate ?? ''),
    oncologistId,
  });
  redirectWithFlash(res, '/receptionist', result.ok ? { message: result.message } : { error: result.error });
});

// --- Doctor Portal ---
app.get('/doctor', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const user = userDao.findById(session.userId);
  const patientFolders = doctorController.listPatientFoldersByOncologist(session.userId);
  const prescriptions = doctorController.listPrescriptionsForDoctor(session.userId);
  const appointments = doctorController.listAppointmentsForDoctor(session.userId);
  const medicines = doctorController.listMedicines();
  const totalTests = patientFolders.reduce(
    (sum, f) => sum + f.outsideTestsByCatalogueNumber.length,
    0
  );

  res.render('doctor', {
    title: 'Doctor Portal — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: 'folders',
    breadcrumbs: [
      { label: 'HospitalApp', href: '/doctor' },
      { label: 'Patient Folders' },
    ],
    topbarAction: { label: 'Appointments', href: '/doctor/appointments' },
    doctorKind: user?.doctorKind ?? null,
    patientFolders,
    upcomingVisitCount: appointments.filter((a) => a.status === AppointmentStatus.SCHEDULED).length,
    activeRxCount: prescriptions.filter((r) => r.status === PrescriptionStatus.ACTIVE).length,
    totalTests,
    medicineCount: medicines.length,
  });
});

app.get('/doctor/appointments', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const appointments = doctorController.listAppointmentsForDoctor(session.userId);
  const patientFolders = doctorController.listPatientFoldersByOncologist(session.userId);
  const today = new Date().toISOString().slice(0, 10);

  res.render('doctor-appointments', {
    title: 'Appointments — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: 'appointments',
    breadcrumbs: [
      { label: 'HospitalApp', href: '/doctor' },
      { label: 'Appointments' },
    ],
    topbarAction: { label: 'Patient Folders', href: '/doctor' },
    appointments,
    patientFolders,
    today,
  });
});

app.get('/doctor/folders/:id', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const folderId = Number.parseInt(String(req.params.id), 10);
  const detail = doctorController.getPatientFolderDetail(session.userId, folderId);
  if (!detail) {
    redirectWithFlash(res, '/doctor', { error: 'Patient folder not found or not assigned to you.' });
    return;
  }

  res.render('doctor-folder', {
    title: `Folder #${detail.folder.id} · ${detail.folder.patientName} — HospitalApp`,
    session,
    flash: getFlash(req),
    activeNav: 'folders',
    breadcrumbs: [
      { label: 'HospitalApp', href: '/doctor' },
      { label: 'Patient Folders', href: '/doctor' },
      { label: detail.folder.patientName },
    ],
    topbarAction: { type: 'print', label: 'Print Chart' },
    folder: detail.folder,
    prescriptions: detail.prescriptions,
    appointments: detail.appointments,
    medicines: doctorController.listMedicines(),
    today: new Date().toISOString().slice(0, 10),
  });
});

app.post('/doctor/folders/:id/clinical', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const folderId = Number.parseInt(String(req.params.id), 10);
  const result = doctorController.addTestsAndAnamnesisToPatientFolder({
    doctorUserId: session.userId,
    folderId,
    anamnesisInformation: String(req.body.anamnesisInformation ?? ''),
    outsideTestsRaw: String(req.body.outsideTestsRaw ?? ''),
  });
  redirectWithFlash(
    res,
    `/doctor/folders/${folderId}`,
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/doctor/folders/:id/appointments', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const folderId = Number.parseInt(String(req.params.id), 10);
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/doctor')
      ? req.body.returnTo
      : `/doctor/folders/${folderId}#timeline`;
  const result = doctorController.createAppointment({
    doctorUserId: session.userId,
    folderId,
    scheduledDate: String(req.body.scheduledDate ?? ''),
    scheduledTime: String(req.body.scheduledTime ?? ''),
    type: String(req.body.type ?? '') as AppointmentType,
    reason: String(req.body.reason ?? ''),
    visitNotes: String(req.body.visitNotes ?? ''),
  });
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.post('/doctor/appointments/:id/update', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const appointmentId = Number.parseInt(String(req.params.id), 10);
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/doctor')
      ? req.body.returnTo
      : '/doctor/appointments';
  const result = doctorController.updateAppointmentDetails({
    doctorUserId: session.userId,
    appointmentId,
    status: String(req.body.status ?? '') as AppointmentStatus,
    visitNotes: String(req.body.visitNotes ?? ''),
  });
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.post('/doctor/folders/:id/prescriptions', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const folderId = Number.parseInt(String(req.params.id), 10);
  const medicineId = Number.parseInt(String(req.body.medicineId ?? ''), 10);
  const result = doctorController.createPrescription({
    doctorUserId: session.userId,
    folderId,
    medicineId,
    dosage: String(req.body.dosage ?? ''),
    frequency: String(req.body.frequency ?? ''),
    duration: String(req.body.duration ?? ''),
    notes: String(req.body.notes ?? ''),
  });
  redirectWithFlash(
    res,
    `/doctor/folders/${folderId}#prescriptions`,
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/doctor/prescriptions/:id/status', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const prescriptionId = Number.parseInt(String(req.params.id), 10);
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/doctor')
      ? req.body.returnTo
      : '/doctor/prescriptions';
  const result = doctorController.updatePrescriptionStatus({
    doctorUserId: session.userId,
    prescriptionId,
    status: String(req.body.status ?? '') as PrescriptionStatus,
  });
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.post('/doctor/prescriptions/:id/delete', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const prescriptionId = Number.parseInt(String(req.params.id), 10);
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/doctor')
      ? req.body.returnTo
      : '/doctor/prescriptions';
  const result = doctorController.deletePrescription({
    doctorUserId: session.userId,
    prescriptionId,
  });
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.get('/doctor/prescriptions', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const prescriptions = doctorController.listPrescriptionsForDoctor(session.userId);
  const patientFolders = doctorController.listPatientFoldersByOncologist(session.userId);
  const medicines = doctorController.listMedicines();

  res.render('doctor-prescriptions', {
    title: 'Prescriptions — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: 'prescriptions',
    breadcrumbs: [
      { label: 'HospitalApp', href: '/doctor' },
      { label: 'Prescriptions' },
    ],
    topbarAction: { label: 'Patient Folders', href: '/doctor' },
    prescriptions,
    patientFolders,
    medicines,
  });
});

app.get('/doctor/medicines', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  res.render('doctor-medicines', {
    title: 'Medicine Catalogue — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: 'medicines',
    breadcrumbs: [
      { label: 'HospitalApp', href: '/doctor' },
      { label: 'Medicine Catalogue' },
    ],
    topbarAction: { label: 'Patient Folders', href: '/doctor' },
    medicines: doctorController.listMedicines(),
  });
});

app.post('/doctor/medicines', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const result = doctorController.addMedicineToCatalogue(
    String(req.body.name ?? ''),
    String(req.body.pharmCompany ?? '')
  );
  redirectWithFlash(
    res,
    '/doctor/medicines',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

async function startServer(): Promise<void> {
  await seedDemoData();
  app.listen(PORT, HOST, () => {
    console.log(`HospitalApp listening on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
