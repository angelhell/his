import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import {
  AdmissionStatus,
  AllergySeverity,
  AppointmentStatus,
  AppointmentType,
  AuditCategory,
  BedStatus,
  BillingCategory,
  ClaimStatus,
  DiagnosticTestCategory,
  DiagnosticTestStatus,
  DispensingStatus,
  formatEnumLabel,
  LevelOfCareer,
  Oncologist,
  OncologistType,
  PrescriptionStatus,
  RefillStatus,
  StockStatus,
  Surgeon,
  SurgeonType,
  SurgicalCaseStatus,
  UserRole,
  WardType,
} from './src/entities.js';
import {
  adminController,
  allergyController,
  auditController,
  billingController,
  doctorController,
  formatCurrency,
  getEnumValues,
  inpatientController,
  pharmacyController,
  prescriptionController,
  receptionistController,
  toCsv,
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
app.locals.refillStatuses = getEnumValues(RefillStatus);
app.locals.appointmentStatuses = getEnumValues(AppointmentStatus);
app.locals.appointmentTypes = getEnumValues(AppointmentType);
app.locals.surgicalCaseStatuses = getEnumValues(SurgicalCaseStatus);
app.locals.diagnosticCategories = getEnumValues(DiagnosticTestCategory);
app.locals.diagnosticStatuses = getEnumValues(DiagnosticTestStatus);
app.locals.billingCategories = getEnumValues(BillingCategory);
app.locals.claimStatuses = getEnumValues(ClaimStatus);
app.locals.wardTypes = getEnumValues(WardType);
app.locals.bedStatuses = getEnumValues(BedStatus);
app.locals.admissionStatuses = getEnumValues(AdmissionStatus);
app.locals.stockStatuses = getEnumValues(StockStatus);
app.locals.dispensingStatuses = getEnumValues(DispensingStatus);
app.locals.allergySeverities = getEnumValues(AllergySeverity);
app.locals.auditCategories = getEnumValues(AuditCategory);
app.locals.formatCurrency = formatCurrency;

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

function redirectForRole(role: UserRole, doctorKind?: 'ONCOLOGIST' | 'SURGEON'): string {
  switch (role) {
    case UserRole.ROLE_ADMIN:
      return '/admin';
    case UserRole.ROLE_RECEPTIONIST:
      return '/receptionist';
    case UserRole.ROLE_DOCTOR:
      return doctorKind === 'SURGEON' ? '/doctor/cases' : '/doctor';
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
        redirectForRole(session.userRole, session.doctorKind) +
          '?error=' +
          encodeURIComponent('You do not have access to that section.')
      );
      return;
    }
    next();
  };
}

function requireAnyRole(roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const session = getSession(req);
    if (!session) {
      res.redirect('/?error=' + encodeURIComponent('Please sign in to continue.'));
      return;
    }
    if (!roles.includes(session.userRole)) {
      res.status(403).redirect(
        redirectForRole(session.userRole, session.doctorKind) +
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

function logAudit(
  req: Request,
  category: AuditCategory,
  action: string,
  summary: string,
  targetLabel: string
): void {
  const session = getSession(req);
  const roleLabel = session
    ? session.doctorKind
      ? formatEnumLabel(session.doctorKind)
      : formatEnumLabel(session.userRole)
    : 'Public';
  auditController.record({
    actorUserId: session?.userId ?? null,
    actorUsername: session?.username ?? 'anonymous',
    actorRole: roleLabel,
    category,
    action,
    summary,
    targetLabel,
  });
}

function sendCsvDownload(res: Response, filename: string, headers: string[], rows: Array<Array<unknown>>): void {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(toCsv(headers, rows));
}

function buildBillingCsvRows() {
  return billingController.listClaims().map((c) => [
    c.claimNumber,
    c.serviceDate,
    c.patientIdCode,
    c.patientName,
    c.folderId,
    formatEnumLabel(c.category),
    c.description,
    c.payerLabel,
    (c.amountCents / 100).toFixed(2),
    (c.insuranceCoveredCents / 100).toFixed(2),
    (c.patientResponsibilityCents / 100).toFixed(2),
    formatEnumLabel(c.status),
    c.submittedDate,
    c.resolvedDate,
    c.notes,
  ]);
}

const BILLING_CSV_HEADERS = [
  'Claim #',
  'Service Date',
  'Patient ID',
  'Patient Name',
  'Folder ID',
  'Category',
  'Description',
  'Payer',
  'Total Charge (USD)',
  'Insurance Covered (USD)',
  'Patient Due (USD)',
  'Status',
  'Submitted Date',
  'Resolved Date',
  'Notes',
];

function requireRoles(allowed: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const session = getSession(req);
    if (!session) {
      res.redirect('/?error=' + encodeURIComponent('Please sign in to continue.'));
      return;
    }
    if (!allowed.includes(session.userRole)) {
      res.status(403).redirect(
        redirectForRole(session.userRole, session.doctorKind) +
          '?error=' +
          encodeURIComponent('You do not have access to that section.')
      );
      return;
    }
    next();
  };
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'HospitalApp' });
});

app.get('/', (req: Request, res: Response) => {
  const session = getSession(req);
  if (session) {
    res.redirect(redirectForRole(session.userRole, session.doctorKind));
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
  auditController.record({
    actorUserId: result.data.id,
    actorUsername: result.data.username,
    actorRole: result.data.doctorKind
      ? formatEnumLabel(result.data.doctorKind)
      : formatEnumLabel(result.data.userRole),
    category: AuditCategory.AUTH,
    action: 'LOGIN',
    summary: `Signed in as ${displayName}.`,
    targetLabel: `User #${result.data.id}`,
  });
  res.redirect(redirectForRole(result.data.userRole, result.data.doctorKind));
});

app.post('/logout', (req: Request, res: Response) => {
  const session = getSession(req);
  if (session) {
    logAudit(req, AuditCategory.AUTH, 'LOGOUT', `Signed out.`, `User #${session.userId}`);
  }
  clearSession(req, res);
  redirectWithFlash(res, '/', { message: 'Signed out.' });
});

// Public registration is restricted to Receptionist and Doctor roles only.
app.get('/register', (req: Request, res: Response) => {
  const session = getSession(req);
  if (session) {
    res.redirect(redirectForRole(session.userRole, session.doctorKind));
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
  if (result.data) {
    auditController.record({
      actorUserId: result.data.id,
      actorUsername: result.data.username,
      actorRole: formatEnumLabel(result.data.userRole),
      category: AuditCategory.AUTH,
      action: 'SELF_REGISTER',
      summary: `Registered account "${result.data.username}" (${formatEnumLabel(result.data.userRole)}).`,
      targetLabel: `User #${result.data.id}`,
    });
  }
  redirectWithFlash(res, '/', { message: result.message });
});

// --- Admin Console ---
app.get('/admin', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const tabRaw = typeof req.query.tab === 'string' ? req.query.tab : 'specialists';
  const activeTab = ['specialists', 'folders', 'billing', 'staff', 'audit'].includes(tabRaw) ? tabRaw : 'specialists';
  const tabLabel =
    activeTab === 'folders'
      ? 'Patient Folders'
      : activeTab === 'billing'
        ? 'Billing & Claims'
        : activeTab === 'staff'
          ? 'Staff & Access'
          : activeTab === 'audit'
            ? 'Audit Log'
            : 'Specialists';

  res.render('admin', {
    title: 'Admin Console — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: activeTab,
    activeTab,
    breadcrumbs: [
      { label: 'HospitalApp', href: '/admin' },
      { label: 'Admin Console' },
      { label: tabLabel },
    ],
    topbarAction:
      activeTab === 'audit'
        ? { label: 'Hospital Report', href: '/admin/reports/summary' }
        : { label: 'Hospital Report', href: '/admin/reports/summary' },
    oncologists: adminController.listOncologists(),
    surgeons: adminController.listSurgeons(),
    patientFolders: adminController.listPatientFolders(),
    openSurgicalCaseCount: adminController.countOpenSurgicalCases(),
    claims: billingController.listClaims(),
    users: adminController.listUsers(),
    auditLogs: auditController.listEntries(),
    allRoles: getEnumValues(UserRole),
    oncologistTypes: getEnumValues(OncologistType),
    surgeonTypes: getEnumValues(SurgeonType),
    levelsOfCareer: getEnumValues(LevelOfCareer),
  });
});

app.post('/admin/billing/:id/update', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  const claimId = Number.parseInt(String(req.params.id), 10);
  const result = billingController.updateClaim({
    claimId,
    status: String(req.body.status ?? '') as ClaimStatus,
    insuranceCoveredRaw: typeof req.body.insuranceCovered === 'string' ? req.body.insuranceCovered : undefined,
    notes: typeof req.body.notes === 'string' ? req.body.notes : undefined,
  });
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.BILLING, 'CLAIM_UPDATED', result.message, result.data.claimNumber);
  }
  redirectWithFlash(res, '/admin?tab=billing', result.ok ? { message: result.message } : { error: result.error });
});

app.post('/admin/billing/:id/delete', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  const claimId = Number.parseInt(String(req.params.id), 10);
  const result = billingController.deleteClaim(claimId);
  if (result.ok) {
    logAudit(req, AuditCategory.BILLING, 'CLAIM_DELETED', result.message, `Claim #${claimId}`);
  }
  redirectWithFlash(res, '/admin?tab=billing', result.ok ? { message: result.message } : { error: result.error });
});

app.get('/admin/reports/summary', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  const session = getSession(req)!;
  res.render('admin-report', {
    title: 'Hospital Operations Report — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: 'report',
    breadcrumbs: [
      { label: 'HospitalApp', href: '/admin' },
      { label: 'Admin Console', href: '/admin' },
      { label: 'Hospital Report' },
    ],
    topbarAction: { type: 'print', label: 'Print Report' },
    generatedAt: new Date().toISOString().replace('T', ' ').slice(0, 16) + ' UTC',
    oncologists: adminController.listOncologists(),
    surgeons: adminController.listSurgeons(),
    patientFolders: adminController.listPatientFolders(),
    openSurgicalCaseCount: adminController.countOpenSurgicalCases(),
    claims: billingController.listClaims(),
    billingSummary: billingController.getSummary(),
    recentAuditLogs: auditController.listEntries().slice(0, 10),
  });
});

app.get('/admin/reports/billing.csv', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  logAudit(req, AuditCategory.BILLING, 'EXPORT_CSV', 'Exported billing & insurance claims CSV report.', 'billing-claims.csv');
  sendCsvDownload(res, 'billing-claims.csv', BILLING_CSV_HEADERS, buildBillingCsvRows());
});

app.get('/admin/reports/folders.csv', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  const rows = adminController.listPatientFolders().map((f) => [
    f.id,
    f.patientIdCode,
    f.patientName,
    f.oncologistName,
    f.firstVisitDate,
    f.upcomingAppointmentCount,
    f.appointmentCount,
    f.activePrescriptionCount,
    f.diagnosticTestCount,
    f.flaggedTestCount,
    f.openSurgicalCaseCount,
    f.outsideTestsByCatalogueNumber.join('; '),
  ]);
  logAudit(req, AuditCategory.ADMIN, 'EXPORT_CSV', 'Exported patient folders census CSV report.', 'patient-folders.csv');
  sendCsvDownload(
    res,
    'patient-folders.csv',
    ['Folder ID', 'Patient ID', 'Patient Name', 'Oncologist', 'First Visit', 'Upcoming Visits', 'Total Visits', 'Active Rx', 'Diagnostic Tests', 'Flagged Tests', 'Open Surgical Cases', 'Outside Test Codes'],
    rows
  );
});

app.get('/admin/reports/audit.csv', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  const rows = auditController.listEntries().map((ev) => [
    ev.id,
    ev.timestamp,
    ev.actorUsername,
    ev.actorRole,
    ev.category,
    ev.action,
    ev.targetLabel,
    ev.summary,
  ]);
  logAudit(req, AuditCategory.ADMIN, 'EXPORT_CSV', 'Exported activity audit log CSV report.', 'audit-log.csv');
  sendCsvDownload(
    res,
    'audit-log.csv',
    ['Event ID', 'Timestamp (UTC)', 'Actor', 'Role', 'Category', 'Action', 'Target', 'Summary'],
    rows
  );
});

// Shared printable Billing Statement (Admin & Receptionist)
app.get('/billing/:id/statement', requireRoles([UserRole.ROLE_ADMIN, UserRole.ROLE_RECEPTIONIST]), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const claimId = Number.parseInt(String(req.params.id), 10);
  const claim = billingController.getClaimById(claimId);
  const backHref = session.userRole === UserRole.ROLE_ADMIN ? '/admin?tab=billing' : '/receptionist/billing';
  if (!claim) {
    redirectWithFlash(res, backHref, { error: 'Billing claim not found.' });
    return;
  }
  res.render('billing-statement', {
    title: `Statement ${claim.claimNumber} — HospitalApp`,
    session,
    flash: getFlash(req),
    activeNav: 'billing',
    breadcrumbs: [
      { label: 'HospitalApp', href: backHref },
      { label: 'Billing & Claims', href: backHref },
      { label: claim.claimNumber },
    ],
    topbarAction: { type: 'print', label: 'Print Statement' },
    claim,
    backHref,
    today: new Date().toISOString().slice(0, 10),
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
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.ADMIN, 'ONCOLOGIST_ADDED', result.message, `User #${result.data.id}`);
  }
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
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.ADMIN, 'SURGEON_ADDED', result.message, `User #${result.data.id}`);
  }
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
  if (result.ok && result.data) {
    logAudit(
      req,
      AuditCategory.ADMIN,
      'STAFF_CREATED',
      `Created ${formatEnumLabel(result.data.userRole)} account "${result.data.username}".`,
      `User #${result.data.id}`
    );
  }
  redirectWithFlash(
    res,
    '/admin?tab=staff',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/admin/staff/:id/edit', requireRole(UserRole.ROLE_ADMIN), async (req: Request, res: Response) => {
  const session = getSession(req)!;
  const targetUserId = Number.parseInt(String(req.params.id), 10);
  const returnTo =
    req.body.returnTo === '/admin?tab=specialists' ? '/admin?tab=specialists' : '/admin?tab=staff';
  const result = await adminController.updateStaffAccount({
    actorAdminId: session.userId,
    targetUserId,
    username: String(req.body.username ?? ''),
    newPassword: String(req.body.newPassword ?? ''),
    userRole: typeof req.body.userRole === 'string' && req.body.userRole
      ? (req.body.userRole as UserRole)
      : undefined,
    name: typeof req.body.name === 'string' ? req.body.name : undefined,
    surname: typeof req.body.surname === 'string' ? req.body.surname : undefined,
    profId: typeof req.body.profId === 'string' ? req.body.profId : undefined,
    oncologistType:
      typeof req.body.oncologistType === 'string' && req.body.oncologistType
        ? (req.body.oncologistType as OncologistType)
        : undefined,
    levelOfCareer:
      typeof req.body.levelOfCareer === 'string' && req.body.levelOfCareer
        ? (req.body.levelOfCareer as LevelOfCareer)
        : undefined,
    surgeonType:
      typeof req.body.surgeonType === 'string' && req.body.surgeonType
        ? (req.body.surgeonType as SurgeonType)
        : undefined,
  });
  if (result.ok && result.data) {
    if (targetUserId === session.userId) {
      session.username = result.data.username;
      session.displayName = result.data.username;
    }
    logAudit(req, AuditCategory.ADMIN, 'STAFF_UPDATED', result.message, `User #${targetUserId}`);
  }
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.post('/admin/staff/:id/delete', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const targetUserId = Number.parseInt(String(req.params.id), 10);
  const returnTo =
    req.body.returnTo === '/admin?tab=specialists' ? '/admin?tab=specialists' : '/admin?tab=staff';
  const result = adminController.deleteStaffAccount(session.userId, targetUserId);
  if (result.ok) {
    logAudit(req, AuditCategory.ADMIN, 'STAFF_DELETED', result.message, `User #${targetUserId}`);
  }
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.post('/admin/patient-folders/:id/reassign', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  const folderId = Number.parseInt(String(req.params.id), 10);
  const oncologistId = Number.parseInt(String(req.body.oncologistId ?? ''), 10);
  const result = adminController.reassignFolderOncologist(folderId, oncologistId);
  if (result.ok) {
    logAudit(req, AuditCategory.ADMIN, 'FOLDER_REASSIGNED', result.message, `Folder #${folderId}`);
  }
  redirectWithFlash(
    res,
    '/admin?tab=folders',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/admin/patient-folders/:id/delete', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  const result = adminController.deletePatientFolder(id);
  if (result.ok) {
    logAudit(req, AuditCategory.ADMIN, 'FOLDER_DELETED', result.message, `Folder #${id}`);
  }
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
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.APPOINTMENT, 'APPOINTMENT_CREATED', result.message, `Folder #${folderId}`);
  }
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
  if (result.ok) {
    logAudit(req, AuditCategory.APPOINTMENT, 'STATUS_UPDATED', result.message, `Appointment #${appointmentId}`);
  }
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
  if (result.ok) {
    logAudit(req, AuditCategory.APPOINTMENT, 'RESCHEDULED', result.message, `Appointment #${appointmentId}`);
  }
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.post('/receptionist/appointments/:id/delete', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const appointmentId = Number.parseInt(String(req.params.id), 10);
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/receptionist')
      ? req.body.returnTo
      : '/receptionist/appointments';
  const result = receptionistController.deleteAppointment(appointmentId);
  if (result.ok) {
    logAudit(req, AuditCategory.APPOINTMENT, 'APPOINTMENT_DELETED', result.message, `Appointment #${appointmentId}`);
  }
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.get('/receptionist/billing', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const claims = billingController.listClaims();
  const billingSummary = billingController.getSummary();
  const folders = receptionistController.listPatients().filter((p) => p.folder !== null);

  res.render('receptionist-billing', {
    title: 'Billing & Claims — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: 'billing',
    breadcrumbs: [
      { label: 'HospitalApp', href: '/receptionist' },
      { label: 'Billing & Claims' },
    ],
    topbarAction: { label: 'Export CSV', href: '/receptionist/reports/billing.csv' },
    claims,
    billingSummary,
    folders,
    today: new Date().toISOString().slice(0, 10),
  });
});

app.post('/receptionist/billing', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const folderId = Number.parseInt(String(req.body.folderId ?? ''), 10);
  const result = billingController.createClaim({
    createdByUserId: session.userId,
    folderId,
    serviceDate: String(req.body.serviceDate ?? ''),
    category: String(req.body.category ?? '') as BillingCategory,
    description: String(req.body.description ?? ''),
    amountRaw: String(req.body.amount ?? ''),
    insuranceCoveredRaw: String(req.body.insuranceCovered ?? ''),
    status: String(req.body.status ?? '') as ClaimStatus,
    notes: String(req.body.notes ?? ''),
  });
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.BILLING, 'CLAIM_CREATED', result.message, result.data.claimNumber);
  }
  redirectWithFlash(res, '/receptionist/billing', result.ok ? { message: result.message } : { error: result.error });
});

app.post('/receptionist/billing/:id/update', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const claimId = Number.parseInt(String(req.params.id), 10);
  const result = billingController.updateClaim({
    claimId,
    status: String(req.body.status ?? '') as ClaimStatus,
    insuranceCoveredRaw: typeof req.body.insuranceCovered === 'string' ? req.body.insuranceCovered : undefined,
    notes: typeof req.body.notes === 'string' ? req.body.notes : undefined,
  });
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.BILLING, 'CLAIM_UPDATED', result.message, result.data.claimNumber);
  }
  redirectWithFlash(res, '/receptionist/billing', result.ok ? { message: result.message } : { error: result.error });
});

app.post('/receptionist/billing/:id/delete', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const claimId = Number.parseInt(String(req.params.id), 10);
  const result = billingController.deleteClaim(claimId);
  if (result.ok) {
    logAudit(req, AuditCategory.BILLING, 'CLAIM_DELETED', result.message, `Claim #${claimId}`);
  }
  redirectWithFlash(res, '/receptionist/billing', result.ok ? { message: result.message } : { error: result.error });
});

app.get('/receptionist/reports/billing.csv', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  logAudit(req, AuditCategory.BILLING, 'EXPORT_CSV', 'Exported billing & insurance claims CSV report.', 'billing-claims.csv');
  sendCsvDownload(res, 'billing-claims.csv', BILLING_CSV_HEADERS, buildBillingCsvRows());
});

app.get('/receptionist/reports/appointments.csv', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const rows = receptionistController.listAppointments().map((a) => [
    a.id,
    a.scheduledDate,
    a.scheduledTime,
    a.patientIdCode,
    a.patientName,
    a.doctorName,
    formatEnumLabel(a.type),
    formatEnumLabel(a.status),
    a.reason,
    a.visitNotes,
  ]);
  logAudit(req, AuditCategory.APPOINTMENT, 'EXPORT_CSV', 'Exported clinic appointments CSV report.', 'appointments.csv');
  sendCsvDownload(
    res,
    'appointments.csv',
    ['ID', 'Date', 'Time', 'Patient ID', 'Patient Name', 'Specialist', 'Type', 'Status', 'Reason', 'Visit Notes'],
    rows
  );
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
  if (result.ok) {
    logAudit(req, AuditCategory.PATIENT, 'PATIENT_UPDATED', result.message, idCode);
  }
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
  if (result.ok && result.data) {
    logAudit(
      req,
      AuditCategory.PATIENT,
      'FOLDER_OPENED',
      result.message,
      `Folder #${result.data.folder.id} · ${result.data.patient.idCode}`
    );
  }
  redirectWithFlash(res, '/receptionist', result.ok ? { message: result.message } : { error: result.error });
});

// --- Doctor Portal ---
app.get('/doctor', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  if (session.doctorKind === 'SURGEON') {
    redirectWithFlash(res, '/doctor/cases', getFlash(req).message || getFlash(req).error
      ? { message: getFlash(req).message ?? undefined, error: getFlash(req).error ?? undefined }
      : {});
    return;
  }
  const user = userDao.findById(session.userId);
  const patientFolders = doctorController.listPatientFoldersByOncologist(session.userId);
  const prescriptions = doctorController.listPrescriptionsForDoctor(session.userId);
  const appointments = doctorController.listAppointmentsForDoctor(session.userId);
  const surgicalCases = doctorController.listSurgicalCasesForDoctor(session.userId);
  const medicines = doctorController.listMedicines();
  const totalTests = patientFolders.reduce(
    (sum, f) => sum + f.diagnosticTestCount,
    0
  );
  const flaggedTestCount = patientFolders.reduce(
    (sum, f) => sum + f.flaggedTestCount,
    0
  );
  const openSurgicalCaseCount = surgicalCases.filter(
    (c) =>
      c.status === SurgicalCaseStatus.REFERRED ||
      c.status === SurgicalCaseStatus.PRE_OP ||
      c.status === SurgicalCaseStatus.SCHEDULED
  ).length;

  res.render('doctor', {
    title: 'Doctor Portal — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: 'folders',
    breadcrumbs: [
      { label: 'HospitalApp', href: '/doctor' },
      { label: 'Patient Folders' },
    ],
    topbarAction: { label: 'Diagnostics', href: '/doctor/diagnostics' },
    doctorKind: user?.doctorKind ?? null,
    patientFolders,
    upcomingVisitCount: appointments.filter((a) => a.status === AppointmentStatus.SCHEDULED).length,
    activeRxCount: prescriptions.filter((r) => r.status === PrescriptionStatus.ACTIVE).length,
    openSurgicalCaseCount,
    totalTests,
    flaggedTestCount,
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
    surgicalCases: detail.surgicalCases,
    diagnosticTests: detail.diagnosticTests,
    admissions: detail.admissions,
    surgeons: doctorController.listSurgeons(),
    medicines: doctorController.listMedicines(),
    today: new Date().toISOString().slice(0, 10),
  });
});

app.post('/doctor/folders/:id/clinical', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const folderId = Number.parseInt(String(req.params.id), 10);
  const existing = doctorController.getPatientFolderDetail(session.userId, folderId);
  const outsideTestsRaw =
    typeof req.body.outsideTestsRaw === 'string' && req.body.outsideTestsRaw.trim().length > 0
      ? req.body.outsideTestsRaw
      : (existing?.folder.outsideTestsByCatalogueNumber ?? []).join(', ');
  const result = doctorController.addTestsAndAnamnesisToPatientFolder({
    doctorUserId: session.userId,
    folderId,
    anamnesisInformation: String(req.body.anamnesisInformation ?? ''),
    outsideTestsRaw,
  });
  if (result.ok) {
    logAudit(req, AuditCategory.CLINICAL, 'ANAMNESIS_SAVED', result.message, `Folder #${folderId}`);
  }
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
  if (result.ok) {
    logAudit(req, AuditCategory.APPOINTMENT, 'APPOINTMENT_CREATED', result.message, `Folder #${folderId}`);
  }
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
  if (result.ok) {
    logAudit(req, AuditCategory.APPOINTMENT, 'VISIT_UPDATED', result.message, `Appointment #${appointmentId}`);
  }
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.post('/doctor/folders/:id/prescriptions', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const folderId = Number.parseInt(String(req.params.id), 10);
  const medicineId = Number.parseInt(String(req.body.medicineId ?? ''), 10);
  const rawRefills = Number.parseInt(String(req.body.refillsTotal ?? '2'), 10);
  const refillsTotal = Number.isNaN(rawRefills) ? 2 : rawRefills;
  const result = doctorController.createPrescription({
    doctorUserId: session.userId,
    folderId,
    medicineId,
    dosage: String(req.body.dosage ?? ''),
    frequency: String(req.body.frequency ?? ''),
    duration: String(req.body.duration ?? ''),
    notes: String(req.body.notes ?? ''),
    refillsTotal,
    safetyOverrideReason: String(req.body.safetyOverrideReason ?? ''),
  });
  if (result.ok) {
    logAudit(req, AuditCategory.PRESCRIPTION, 'RX_ISSUED', result.message, `Folder #${folderId}`);
  }
  redirectWithFlash(
    res,
    `/doctor/folders/${folderId}#prescriptions`,
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/doctor/prescriptions/:id/edit', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const prescriptionId = Number.parseInt(String(req.params.id), 10);
  const medicineId = Number.parseInt(String(req.body.medicineId ?? ''), 10);
  const refillsTotal = Number.parseInt(String(req.body.refillsTotal ?? '0'), 10);
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/doctor')
      ? req.body.returnTo
      : '/doctor/prescriptions';
  const result = doctorController.updatePrescription({
    doctorUserId: session.userId,
    prescriptionId,
    medicineId,
    dosage: String(req.body.dosage ?? ''),
    frequency: String(req.body.frequency ?? ''),
    duration: String(req.body.duration ?? ''),
    notes: String(req.body.notes ?? ''),
    status: String(req.body.status ?? '') as PrescriptionStatus,
    refillsTotal,
    safetyOverrideReason: String(req.body.safetyOverrideReason ?? ''),
  });
  if (result.ok) {
    logAudit(req, AuditCategory.PRESCRIPTION, 'RX_UPDATED', result.message, `Prescription #${prescriptionId}`);
  }
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.post('/doctor/prescriptions/:id/refill-respond', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const prescriptionId = Number.parseInt(String(req.params.id), 10);
  const decisionRaw = String(req.body.decision ?? '').toUpperCase();
  const decision =
    decisionRaw === 'APPROVE' || decisionRaw === 'DENY' || decisionRaw === 'CLEAR'
      ? decisionRaw
      : 'CLEAR';
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/doctor')
      ? req.body.returnTo
      : '/doctor/prescriptions';
  const result = doctorController.respondToRefillRequest({
    doctorUserId: session.userId,
    prescriptionId,
    decision,
    note: String(req.body.note ?? ''),
  });
  if (result.ok) {
    logAudit(req, AuditCategory.PRESCRIPTION, `REFILL_${decision}`, result.message, `Prescription #${prescriptionId}`);
  }
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.post(
  '/prescriptions/:id/request-refill',
  requireAnyRole([UserRole.ROLE_RECEPTIONIST, UserRole.ROLE_DOCTOR]),
  (req: Request, res: Response) => {
    const prescriptionId = Number.parseInt(String(req.params.id), 10);
    const session = getSession(req)!;
    const defaultTarget =
      session.userRole === UserRole.ROLE_RECEPTIONIST ? '/receptionist' : '/doctor/prescriptions';
    const returnTo =
      typeof req.body.returnTo === 'string' &&
      (req.body.returnTo.startsWith('/receptionist') || req.body.returnTo.startsWith('/doctor'))
        ? req.body.returnTo
        : defaultTarget;
    const result = prescriptionController.requestRefill({
      prescriptionId,
      note: String(req.body.note ?? ''),
    });
    if (result.ok) {
      logAudit(req, AuditCategory.PRESCRIPTION, 'REFILL_REQUESTED', result.message, `Prescription #${prescriptionId}`);
    }
    redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
  }
);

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
  if (result.ok) {
    logAudit(req, AuditCategory.PRESCRIPTION, 'RX_STATUS_UPDATED', result.message, `Prescription #${prescriptionId}`);
  }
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
  if (result.ok) {
    logAudit(req, AuditCategory.PRESCRIPTION, 'RX_DELETED', result.message, `Prescription #${prescriptionId}`);
  }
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

app.get('/doctor/diagnostics', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const isSurgeon = session.doctorKind === 'SURGEON';
  const diagnosticTests = doctorController.listDiagnosticTestsForDoctor(session.userId);
  const patientFolders = doctorController.listPatientFoldersByOncologist(session.userId);
  const today = new Date().toISOString().slice(0, 10);

  res.render('doctor-diagnostics', {
    title: 'Diagnostics — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: 'diagnostics',
    breadcrumbs: [
      { label: 'HospitalApp', href: isSurgeon ? '/doctor/cases' : '/doctor' },
      { label: 'Diagnostics' },
    ],
    topbarAction: isSurgeon
      ? { label: 'Surgical Cases', href: '/doctor/cases' }
      : { label: 'Patient Folders', href: '/doctor' },
    doctorKind: session.doctorKind ?? null,
    diagnosticTests,
    patientFolders,
    today,
  });
});

app.post('/doctor/diagnostics', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const folderId = Number.parseInt(String(req.body.folderId ?? ''), 10);
  const result = doctorController.createDiagnosticTest({
    doctorUserId: session.userId,
    folderId,
    catalogueNumber: String(req.body.catalogueNumber ?? ''),
    testName: String(req.body.testName ?? ''),
    category: String(req.body.category ?? '') as DiagnosticTestCategory,
    status: String(req.body.status ?? '') as DiagnosticTestStatus,
    resultSummary: String(req.body.resultSummary ?? ''),
    abnormalFlag: req.body.abnormalFlag === 'on' || req.body.abnormalFlag === 'true',
  });
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.DIAGNOSTICS, 'ORDER_CREATED', result.message, `Folder #${folderId}`);
  }
  redirectWithFlash(res, '/doctor/diagnostics', result.ok ? { message: result.message } : { error: result.error });
});

app.post('/doctor/folders/:id/diagnostics', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const folderId = Number.parseInt(String(req.params.id), 10);
  const result = doctorController.createDiagnosticTest({
    doctorUserId: session.userId,
    folderId,
    catalogueNumber: String(req.body.catalogueNumber ?? ''),
    testName: String(req.body.testName ?? ''),
    category: String(req.body.category ?? '') as DiagnosticTestCategory,
    status: String(req.body.status ?? '') as DiagnosticTestStatus,
    resultSummary: String(req.body.resultSummary ?? ''),
    abnormalFlag: req.body.abnormalFlag === 'on' || req.body.abnormalFlag === 'true',
  });
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.DIAGNOSTICS, 'ORDER_CREATED', result.message, `Folder #${folderId}`);
  }
  redirectWithFlash(
    res,
    `/doctor/folders/${folderId}#diagnostics`,
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/doctor/diagnostics/:id/update', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const testId = Number.parseInt(String(req.params.id), 10);
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/doctor')
      ? req.body.returnTo
      : '/doctor/diagnostics';
  const result = doctorController.updateDiagnosticTest({
    doctorUserId: session.userId,
    testId,
    status: String(req.body.status ?? '') as DiagnosticTestStatus,
    resultDate: String(req.body.resultDate ?? ''),
    resultSummary: String(req.body.resultSummary ?? ''),
    abnormalFlag: req.body.abnormalFlag === 'on' || req.body.abnormalFlag === 'true',
  });
  if (result.ok && result.data) {
    logAudit(
      req,
      AuditCategory.DIAGNOSTICS,
      result.data.abnormalFlag ? 'RESULT_FLAGGED' : 'RESULT_UPDATED',
      `${result.message} Status: ${formatEnumLabel(result.data.status)}.`,
      `Folder #${result.data.patientFolderId}`
    );
  }
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.post('/doctor/diagnostics/:id/delete', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const testId = Number.parseInt(String(req.params.id), 10);
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/doctor')
      ? req.body.returnTo
      : '/doctor/diagnostics';
  const result = doctorController.deleteDiagnosticTest(session.userId, testId);
  if (result.ok) {
    logAudit(req, AuditCategory.DIAGNOSTICS, 'ORDER_DELETED', result.message, `Test #${testId}`);
  }
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.get('/doctor/cases', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const user = userDao.findById(session.userId);
  const doctorKind = user?.doctorKind ?? null;
  const surgicalCases = doctorController.listSurgicalCasesForDoctor(session.userId);
  const patientFolders = doctorController.listPatientFoldersByOncologist(session.userId);
  const surgeons = doctorController.listSurgeons();
  const today = new Date().toISOString().slice(0, 10);

  res.render('doctor-cases', {
    title: 'Surgical Cases — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: 'cases',
    breadcrumbs: [
      { label: 'HospitalApp', href: doctorKind === 'SURGEON' ? '/doctor/cases' : '/doctor' },
      { label: 'Surgical Cases' },
    ],
    topbarAction:
      doctorKind === 'SURGEON'
        ? { label: 'Diagnostics', href: '/doctor/diagnostics' }
        : { label: 'Patient Folders', href: '/doctor' },
    doctorKind,
    surgicalCases,
    patientFolders,
    surgeons,
    today,
  });
});

app.get('/doctor/cases/:id', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const caseId = Number.parseInt(String(req.params.id), 10);
  const detail = doctorController.getSurgicalCaseDetail(session.userId, caseId);
  if (!detail) {
    redirectWithFlash(res, '/doctor/cases', { error: 'Surgical case not found or not accessible.' });
    return;
  }

  res.render('doctor-case-detail', {
    title: `Case #${detail.surgicalCase.id} · ${detail.surgicalCase.patientName} — HospitalApp`,
    session,
    flash: getFlash(req),
    activeNav: 'cases',
    breadcrumbs: [
      { label: 'HospitalApp', href: session.doctorKind === 'SURGEON' ? '/doctor/cases' : '/doctor' },
      { label: 'Surgical Cases', href: '/doctor/cases' },
      { label: `Case #${detail.surgicalCase.id}` },
    ],
    topbarAction: { type: 'print', label: 'Print Case' },
    surgicalCase: detail.surgicalCase,
    folder: detail.folder,
    diagnosticTests: detail.diagnosticTests,
    canEditClinical: detail.canEditClinical,
  });
});

app.post('/doctor/folders/:id/referrals', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const folderId = Number.parseInt(String(req.params.id || req.body.folderId), 10);
  const surgeonId = Number.parseInt(String(req.body.surgeonId ?? ''), 10);
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/doctor')
      ? req.body.returnTo
      : `/doctor/folders/${folderId}#surgical-cases`;
  const result = doctorController.createSurgicalReferral({
    referringOncologistId: session.userId,
    folderId,
    surgeonId,
    procedureName: String(req.body.procedureName ?? ''),
    referralReason: String(req.body.referralReason ?? ''),
    scheduledDate: String(req.body.scheduledDate ?? ''),
    operatingRoom: String(req.body.operatingRoom ?? ''),
  });
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.SURGERY, 'REFERRAL_CREATED', result.message, `Case #${result.data.id}`);
  }
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.post('/doctor/cases/refer', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const folderId = Number.parseInt(String(req.body.folderId ?? ''), 10);
  const surgeonId = Number.parseInt(String(req.body.surgeonId ?? ''), 10);
  const result = doctorController.createSurgicalReferral({
    referringOncologistId: session.userId,
    folderId,
    surgeonId,
    procedureName: String(req.body.procedureName ?? ''),
    referralReason: String(req.body.referralReason ?? ''),
    scheduledDate: String(req.body.scheduledDate ?? ''),
    operatingRoom: String(req.body.operatingRoom ?? ''),
  });
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.SURGERY, 'REFERRAL_CREATED', result.message, `Case #${result.data.id}`);
  }
  redirectWithFlash(res, '/doctor/cases', result.ok ? { message: result.message } : { error: result.error });
});

app.post('/doctor/cases/:id/update', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const caseId = Number.parseInt(String(req.params.id), 10);
  const result = doctorController.updateSurgicalCase({
    userId: session.userId,
    caseId,
    status: String(req.body.status ?? '') as SurgicalCaseStatus,
    scheduledDate: String(req.body.scheduledDate ?? ''),
    operatingRoom: String(req.body.operatingRoom ?? ''),
    preOpNotes: String(req.body.preOpNotes ?? ''),
    postOpNotes: String(req.body.postOpNotes ?? ''),
  });
  if (result.ok && result.data) {
    logAudit(
      req,
      AuditCategory.SURGERY,
      'CASE_UPDATED',
      `Updated surgical case status to ${formatEnumLabel(result.data.status)}.`,
      `Case #${caseId}`
    );
  }
  redirectWithFlash(
    res,
    `/doctor/cases/${caseId}`,
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/doctor/cases/:id/delete', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const caseId = Number.parseInt(String(req.params.id), 10);
  const returnTo =
    typeof req.body.returnTo === 'string' && req.body.returnTo.startsWith('/doctor')
      ? req.body.returnTo
      : '/doctor/cases';
  const result = doctorController.deleteSurgicalCase(session.userId, caseId);
  if (result.ok) {
    logAudit(req, AuditCategory.SURGERY, 'CASE_DELETED', result.message, `Case #${caseId}`);
  }
  redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
});

app.get('/doctor/medicines', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const isSurgeon = session.doctorKind === 'SURGEON';
  res.render('doctor-medicines', {
    title: 'Medicine Catalogue — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: 'medicines',
    breadcrumbs: [
      { label: 'HospitalApp', href: isSurgeon ? '/doctor/cases' : '/doctor' },
      { label: 'Medicine Catalogue' },
    ],
    topbarAction: isSurgeon
      ? { label: 'Surgical Cases', href: '/doctor/cases' }
      : { label: 'Patient Folders', href: '/doctor' },
    medicines: doctorController.listMedicines(),
  });
});

app.post('/doctor/medicines', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const tagsRaw = String(req.body.contraindicationsRaw ?? '');
  const contraindications = tagsRaw
    .split(/[,;\n]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const stockQtyRaw = Number.parseInt(String(req.body.stockQty ?? ''), 10);
  const reorderRaw = Number.parseInt(String(req.body.reorderLevel ?? ''), 10);
  const result = doctorController.addMedicineToCatalogue(
    String(req.body.name ?? ''),
    String(req.body.pharmCompany ?? ''),
    {
      stockQty: Number.isNaN(stockQtyRaw) ? undefined : stockQtyRaw,
      reorderLevel: Number.isNaN(reorderRaw) ? undefined : reorderRaw,
      unitLabel: typeof req.body.unitLabel === 'string' ? req.body.unitLabel : undefined,
      contraindications,
    }
  );
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.MEDICINE, 'MEDICINE_ADDED', result.message, `Medicine #${result.data.id}`);
  }
  redirectWithFlash(
    res,
    '/doctor/medicines',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/doctor/medicines/:id/edit', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  const result = doctorController.updateMedicine(
    id,
    String(req.body.name ?? ''),
    String(req.body.pharmCompany ?? ''),
    typeof req.body.contraindicationsRaw === 'string' ? req.body.contraindicationsRaw : undefined
  );
  if (result.ok) {
    logAudit(req, AuditCategory.MEDICINE, 'MEDICINE_UPDATED', result.message, `Medicine #${id}`);
  }
  redirectWithFlash(
    res,
    '/doctor/medicines',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.get('/doctor/reports/diagnostics.csv', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const rows = doctorController.listDiagnosticTestsForDoctor(session.userId).map((t) => [
    t.catalogueNumber,
    t.testName,
    formatEnumLabel(t.category),
    t.patientIdCode,
    t.patientName,
    t.orderedByName,
    t.orderedAt,
    t.resultDate,
    formatEnumLabel(t.status),
    t.abnormalFlag ? 'Yes' : 'No',
    t.resultSummary,
  ]);
  logAudit(req, AuditCategory.DIAGNOSTICS, 'EXPORT_CSV', 'Exported diagnostic orders & results CSV report.', 'diagnostics.csv');
  sendCsvDownload(
    res,
    'diagnostics.csv',
    ['Catalogue #', 'Test Name', 'Category', 'Patient ID', 'Patient Name', 'Ordered By', 'Ordered Date', 'Result Date', 'Status', 'Abnormal', 'Summary'],
    rows
  );
});

app.get('/doctor/reports/cases.csv', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const rows = doctorController.listSurgicalCasesForDoctor(session.userId).map((c) => [
    c.id,
    c.patientIdCode,
    c.patientName,
    c.procedureName,
    c.referringDoctorName,
    c.surgeonName,
    c.scheduledDate,
    c.operatingRoom,
    formatEnumLabel(c.status),
    c.referralReason,
    c.preOpNotes,
    c.postOpNotes,
  ]);
  logAudit(req, AuditCategory.SURGERY, 'EXPORT_CSV', 'Exported surgical cases CSV report.', 'surgical-cases.csv');
  sendCsvDownload(
    res,
    'surgical-cases.csv',
    ['Case #', 'Patient ID', 'Patient Name', 'Procedure', 'Referring Oncologist', 'Surgeon', 'Date', 'OR', 'Status', 'Referral Reason', 'Pre-Op Notes', 'Post-Op Notes'],
    rows
  );
});

app.get('/doctor/reports/prescriptions.csv', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const rows = doctorController.listPrescriptionsForDoctor(session.userId).map((rx) => [
    rx.id,
    rx.prescribedAt,
    rx.patientIdCode,
    rx.patientName,
    rx.medicineName,
    rx.pharmCompany,
    rx.dosage,
    rx.frequency,
    rx.duration,
    `${rx.refillsRemaining}/${rx.refillsTotal}`,
    formatEnumLabel(rx.refillStatus),
    rx.dispensingStatus ? formatEnumLabel(rx.dispensingStatus) : '—',
    rx.safetyAlertSummary || 'Clear',
    formatEnumLabel(rx.status),
    rx.notes,
  ]);
  logAudit(req, AuditCategory.PRESCRIPTION, 'EXPORT_CSV', 'Exported prescriptions CSV report.', 'prescriptions.csv');
  sendCsvDownload(
    res,
    'prescriptions.csv',
    ['Rx #', 'Date', 'Patient ID', 'Patient Name', 'Medicine', 'Company', 'Dosage', 'Frequency', 'Duration', 'Refills Left', 'Refill Status', 'Dispensing Status', 'Safety Alert', 'Status', 'Notes'],
    rows
  );
});

app.post('/doctor/medicines/:id/delete', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  const result = doctorController.deleteMedicine(id);
  if (result.ok) {
    logAudit(req, AuditCategory.MEDICINE, 'MEDICINE_DELETED', result.message, `Medicine #${id}`);
  }
  redirectWithFlash(
    res,
    '/doctor/medicines',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

// ---------- Inpatient Wards, Beds & Discharge Summaries ----------
const ALL_STAFF_ROLES = [UserRole.ROLE_ADMIN, UserRole.ROLE_RECEPTIONIST, UserRole.ROLE_DOCTOR];

app.get('/inpatient', requireAnyRole(ALL_STAFF_ROLES), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const doctors = [
    ...adminController.listOncologists(),
    ...adminController.listSurgeons(),
  ];
  res.render('inpatient', {
    title: 'Inpatient Wards & Beds — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: 'inpatient',
    breadcrumbs: [
      { label: 'HospitalApp', href: redirectForRole(session.userRole, session.doctorKind) },
      { label: 'Inpatient & Beds' },
    ],
    topbarAction: { type: 'print', label: 'Print Board' },
    summary: inpatientController.getSummary(),
    beds: inpatientController.listBeds(),
    availableBeds: inpatientController.listAvailableBeds(),
    admissions: inpatientController.listAdmissions(),
    folders: adminController.listPatientFolders(),
    doctors,
    canManageBeds: session.userRole === UserRole.ROLE_ADMIN || session.userRole === UserRole.ROLE_RECEPTIONIST,
    today: new Date().toISOString().slice(0, 10),
  });
});

app.post(
  '/inpatient/beds',
  requireAnyRole([UserRole.ROLE_ADMIN, UserRole.ROLE_RECEPTIONIST]),
  (req: Request, res: Response) => {
    const result = inpatientController.addBed({
      bedCode: String(req.body.bedCode ?? ''),
      ward: String(req.body.ward ?? '') as WardType,
      roomNumber: String(req.body.roomNumber ?? ''),
      notes: String(req.body.notes ?? ''),
    });
    if (result.ok && result.data) {
      logAudit(req, AuditCategory.INPATIENT, 'BED_CREATED', result.message, result.data.bedCode);
    }
    redirectWithFlash(
      res,
      '/inpatient#bed-board',
      result.ok ? { message: result.message } : { error: result.error }
    );
  }
);

app.post('/inpatient/beds/:id/status', requireAnyRole(ALL_STAFF_ROLES), (req: Request, res: Response) => {
  const bedId = Number.parseInt(String(req.params.id), 10);
  const result = inpatientController.updateBedStatus({
    bedId,
    status: String(req.body.status ?? '') as BedStatus,
  });
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.INPATIENT, 'BED_STATUS_UPDATED', result.message, result.data.bedCode);
  }
  redirectWithFlash(
    res,
    '/inpatient#bed-board',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/inpatient/admissions', requireAnyRole(ALL_STAFF_ROLES), (req: Request, res: Response) => {
  const folderId = Number.parseInt(String(req.body.folderId ?? ''), 10);
  const bedId = Number.parseInt(String(req.body.bedId ?? ''), 10);
  const attendingDoctorId = Number.parseInt(String(req.body.attendingDoctorId ?? ''), 10);
  const result = inpatientController.admitPatient({
    folderId,
    bedId,
    attendingDoctorId,
    admittedAt: String(req.body.admittedAt ?? ''),
    expectedDischargeDate: String(req.body.expectedDischargeDate ?? ''),
    admittingDiagnosis: String(req.body.admittingDiagnosis ?? ''),
    wardNotes: String(req.body.wardNotes ?? ''),
  });
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.INPATIENT, 'PATIENT_ADMITTED', result.message, result.data.admissionNumber);
  }
  redirectWithFlash(
    res,
    result.ok && result.data ? `/inpatient/admissions/${result.data.id}` : '/inpatient#admit-patient',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.get('/inpatient/admissions/:id', requireAnyRole(ALL_STAFF_ROLES), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const admissionId = Number.parseInt(String(req.params.id), 10);
  const admission = inpatientController.getAdmissionById(admissionId);
  if (!admission) {
    redirectWithFlash(res, '/inpatient', { error: 'Inpatient admission not found.' });
    return;
  }
  res.render('inpatient-detail', {
    title: `${admission.admissionNumber} · ${admission.patientName} — HospitalApp`,
    session,
    flash: getFlash(req),
    activeNav: 'inpatient',
    breadcrumbs: [
      { label: 'HospitalApp', href: redirectForRole(session.userRole, session.doctorKind) },
      { label: 'Inpatient & Beds', href: '/inpatient' },
      { label: admission.admissionNumber },
    ],
    topbarAction: { type: 'print', label: 'Print Summary' },
    admission,
    availableBeds: inpatientController.listAvailableBeds(),
    canDischarge: session.userRole === UserRole.ROLE_DOCTOR || session.userRole === UserRole.ROLE_ADMIN,
    today: new Date().toISOString().slice(0, 10),
  });
});

app.post('/inpatient/admissions/:id/notes', requireAnyRole(ALL_STAFF_ROLES), (req: Request, res: Response) => {
  const admissionId = Number.parseInt(String(req.params.id), 10);
  const result = inpatientController.updateWardNotes({
    admissionId,
    wardNotes: String(req.body.wardNotes ?? ''),
    expectedDischargeDate: String(req.body.expectedDischargeDate ?? ''),
  });
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.INPATIENT, 'WARD_NOTES_UPDATED', result.message, result.data.admissionNumber);
  }
  redirectWithFlash(
    res,
    `/inpatient/admissions/${admissionId}`,
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/inpatient/admissions/:id/transfer', requireAnyRole(ALL_STAFF_ROLES), (req: Request, res: Response) => {
  const admissionId = Number.parseInt(String(req.params.id), 10);
  const newBedId = Number.parseInt(String(req.body.newBedId ?? ''), 10);
  const result = inpatientController.transferBed({
    admissionId,
    newBedId,
    reason: String(req.body.reason ?? ''),
  });
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.INPATIENT, 'BED_TRANSFERRED', result.message, result.data.admissionNumber);
  }
  redirectWithFlash(
    res,
    `/inpatient/admissions/${admissionId}`,
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post(
  '/inpatient/admissions/:id/discharge',
  requireAnyRole([UserRole.ROLE_DOCTOR, UserRole.ROLE_ADMIN]),
  (req: Request, res: Response) => {
    const admissionId = Number.parseInt(String(req.params.id), 10);
    const result = inpatientController.dischargePatient({
      admissionId,
      dischargedAt: String(req.body.dischargedAt ?? ''),
      dischargeSummary: String(req.body.dischargeSummary ?? ''),
      dischargeInstructions: String(req.body.dischargeInstructions ?? ''),
      dischargeMedications: String(req.body.dischargeMedications ?? ''),
      followUpPlan: String(req.body.followUpPlan ?? ''),
    });
    if (result.ok && result.data) {
      logAudit(req, AuditCategory.INPATIENT, 'PATIENT_DISCHARGED', result.message, result.data.admissionNumber);
    }
    redirectWithFlash(
      res,
      `/inpatient/admissions/${admissionId}`,
      result.ok ? { message: result.message } : { error: result.error }
    );
  }
);

app.get('/inpatient/reports/admissions.csv', requireAnyRole(ALL_STAFF_ROLES), (req: Request, res: Response) => {
  const rows = inpatientController.listAdmissions().map((a) => [
    a.admissionNumber,
    a.patientIdCode,
    a.patientName,
    a.bedCode,
    formatEnumLabel(a.ward),
    a.attendingDoctorName,
    a.admittedAt,
    a.expectedDischargeDate,
    a.dischargedAt,
    formatEnumLabel(a.status),
    a.admittingDiagnosis,
    a.dischargeSummary,
  ]);
  logAudit(req, AuditCategory.INPATIENT, 'EXPORT_CSV', 'Exported inpatient admissions CSV report.', 'inpatient-admissions.csv');
  sendCsvDownload(
    res,
    'inpatient-admissions.csv',
    ['Admission #', 'Patient ID', 'Patient Name', 'Bed', 'Ward', 'Attending', 'Admitted', 'Est. Discharge', 'Discharged', 'Status', 'Diagnosis', 'Discharge Summary'],
    rows
  );
});

// ---------- Pharmacy Inventory, Stock Alerts & Dispensing Queue ----------
app.get('/pharmacy', requireAnyRole(ALL_STAFF_ROLES), (req: Request, res: Response) => {
  const session = getSession(req)!;
  res.render('pharmacy', {
    title: 'Pharmacy & Dispensing — HospitalApp',
    session,
    flash: getFlash(req),
    activeNav: 'pharmacy',
    breadcrumbs: [
      { label: 'HospitalApp', href: redirectForRole(session.userRole, session.doctorKind) },
      { label: 'Pharmacy' },
    ],
    topbarAction: { type: 'print', label: 'Print Queue' },
    summary: pharmacyController.getSummary(),
    inventory: pharmacyController.listInventory(),
    dispensingQueue: pharmacyController.listDispensingQueue(),
  });
});

app.post('/pharmacy/inventory/:id/adjust', requireAnyRole(ALL_STAFF_ROLES), (req: Request, res: Response) => {
  const medicineId = Number.parseInt(String(req.params.id), 10);
  const setQtyRaw = String(req.body.setQty ?? '').trim();
  const reorderRaw = String(req.body.reorderLevel ?? '').trim();
  const result = pharmacyController.adjustStock({
    medicineId,
    setQty: setQtyRaw !== '' ? Number.parseInt(setQtyRaw, 10) : undefined,
    reorderLevel: reorderRaw !== '' ? Number.parseInt(reorderRaw, 10) : undefined,
    unitLabel: typeof req.body.unitLabel === 'string' ? req.body.unitLabel : undefined,
    lotNumber: typeof req.body.lotNumber === 'string' ? req.body.lotNumber : undefined,
    expiryDate: typeof req.body.expiryDate === 'string' ? req.body.expiryDate : undefined,
    contraindicationsRaw:
      typeof req.body.contraindicationsRaw === 'string' ? req.body.contraindicationsRaw : undefined,
  });
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.PHARMACY, 'STOCK_ADJUSTED', result.message, result.data.sku);
  }
  redirectWithFlash(
    res,
    '/pharmacy#inventory',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.post('/pharmacy/dispensing/:id/status', requireAnyRole(ALL_STAFF_ROLES), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const dispenseId = Number.parseInt(String(req.params.id), 10);
  const qtyRaw = Number.parseInt(String(req.body.quantity ?? ''), 10);
  const result = pharmacyController.updateDispenseStatus({
    dispenseId,
    status: String(req.body.status ?? '') as DispensingStatus,
    quantity: Number.isNaN(qtyRaw) ? undefined : qtyRaw,
    lotNumber: typeof req.body.lotNumber === 'string' ? req.body.lotNumber : undefined,
    notes: typeof req.body.notes === 'string' ? req.body.notes : undefined,
    actorUsername: session.username,
  });
  if (result.ok && result.data) {
    logAudit(req, AuditCategory.PHARMACY, `DISPENSE_${result.data.status}`, result.message, `Dispense #${dispenseId}`);
  }
  redirectWithFlash(
    res,
    '/pharmacy#dispensing-queue',
    result.ok ? { message: result.message } : { error: result.error }
  );
});

app.get('/pharmacy/reports/inventory.csv', requireAnyRole(ALL_STAFF_ROLES), (req: Request, res: Response) => {
  const rows = pharmacyController.listInventory().map((m) => [
    m.sku,
    m.name,
    m.pharmCompany,
    m.lotNumber,
    m.expiryDate,
    m.stockQty,
    m.reorderLevel,
    m.unitLabel,
    formatEnumLabel(m.stockStatus),
    (m.contraindications || []).join('; '),
    m.pendingDispenseCount,
  ]);
  logAudit(req, AuditCategory.PHARMACY, 'EXPORT_CSV', 'Exported pharmacy inventory CSV report.', 'pharmacy-inventory.csv');
  sendCsvDownload(
    res,
    'pharmacy-inventory.csv',
    ['SKU', 'Medicine', 'Company', 'Lot #', 'Expiry Date', 'On Hand', 'Reorder Level', 'Unit', 'Status', 'Allergy Tags', 'Queued Dispenses'],
    rows
  );
});

app.get('/pharmacy/reports/dispensing.csv', requireAnyRole(ALL_STAFF_ROLES), (req: Request, res: Response) => {
  const rows = pharmacyController.listDispensingQueue().map((d) => [
    d.id,
    d.prescriptionId,
    d.createdAt,
    d.patientIdCode,
    d.patientName,
    d.medicineSku,
    d.medicineName,
    d.dosage,
    d.frequency,
    d.quantity,
    d.unitLabel,
    d.lotNumber,
    formatEnumLabel(d.status),
    d.safetyAlertSummary || 'Clear',
    d.dispensedByUsername,
    d.dispensedAt,
    d.notes,
  ]);
  logAudit(req, AuditCategory.PHARMACY, 'EXPORT_CSV', 'Exported pharmacy dispensing queue CSV report.', 'dispensing-queue.csv');
  sendCsvDownload(
    res,
    'dispensing-queue.csv',
    ['Queue #', 'Rx #', 'Queued Date', 'Patient ID', 'Patient Name', 'SKU', 'Medicine', 'Dosage', 'Frequency', 'Qty', 'Unit', 'Lot #', 'Status', 'Safety Check', 'Dispensed By', 'Dispensed Date', 'Notes'],
    rows
  );
});

// ---------- Patient Allergies & Safety Profile ----------
function safeAllergyReturnTo(raw: unknown, patientIdCode: string, role: UserRole): string {
  if (typeof raw === 'string' && (raw.startsWith('/doctor') || raw.startsWith('/receptionist'))) {
    return raw;
  }
  return role === UserRole.ROLE_RECEPTIONIST
    ? `/receptionist/patients/${encodeURIComponent(patientIdCode)}#allergies`
    : '/doctor';
}

app.post(
  '/patients/:idCode/allergies',
  requireAnyRole([UserRole.ROLE_RECEPTIONIST, UserRole.ROLE_DOCTOR, UserRole.ROLE_ADMIN]),
  (req: Request, res: Response) => {
    const session = getSession(req)!;
    const patientIdCode = String(req.params.idCode);
    const returnTo = safeAllergyReturnTo(req.body.returnTo, patientIdCode, session.userRole);
    const result = allergyController.addAllergy({
      patientIdCode,
      substance: String(req.body.substance ?? ''),
      reaction: String(req.body.reaction ?? ''),
      severity: String(req.body.severity ?? '') as AllergySeverity,
    });
    if (result.ok) {
      logAudit(req, AuditCategory.PATIENT, 'ALLERGY_ADDED', result.message, patientIdCode);
    }
    redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
  }
);

app.post(
  '/patients/:idCode/allergies/remove',
  requireAnyRole([UserRole.ROLE_RECEPTIONIST, UserRole.ROLE_DOCTOR, UserRole.ROLE_ADMIN]),
  (req: Request, res: Response) => {
    const session = getSession(req)!;
    const patientIdCode = String(req.params.idCode);
    const returnTo = safeAllergyReturnTo(req.body.returnTo, patientIdCode, session.userRole);
    const result = allergyController.removeAllergy(patientIdCode, String(req.body.substance ?? ''));
    if (result.ok) {
      logAudit(req, AuditCategory.PATIENT, 'ALLERGY_REMOVED', result.message, patientIdCode);
    }
    redirectWithFlash(res, returnTo, result.ok ? { message: result.message } : { error: result.error });
  }
);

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
