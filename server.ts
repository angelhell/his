import crypto from 'crypto';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import {
  LevelOfCareer,
  OncologistType,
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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Resolve views relative to project root whether running via tsx or compiled dist/server.js
const viewsDir = path.basename(__dirname) === 'dist'
  ? path.join(__dirname, '..', 'views')
  : path.join(__dirname, 'views');

const SESSION_COOKIE = 'his_session';
const PORT = Number(process.env.PORT || 3000);
const HOST = '0.0.0.0';

interface SessionData {
  userId: number;
  username: string;
  userRole: UserRole;
  doctorKind?: 'ONCOLOGIST' | 'SURGEON';
}

const sessions = new Map<string, SessionData>();

const app = express();
app.set('trust proxy', 1);
app.set('view engine', 'ejs');
app.set('views', viewsDir);

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(cookieParser(process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex')));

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
      res.redirect('/?error=' + encodeURIComponent('Please log in to continue.'));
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
  res.redirect(qs ? `${target}?${qs}` : target);
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'HospitalApp (HIS)' });
});

app.get('/', (req: Request, res: Response) => {
  const session = getSession(req);
  if (session) {
    res.redirect(redirectForRole(session.userRole));
    return;
  }
  const flash = getFlash(req);
  res.render('index', {
    title: 'HospitalApp (HIS) — Login',
    session: null,
    flash,
    roles: getEnumValues(UserRole),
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

  createSession(req, res, {
    userId: result.data.id,
    username: result.data.username,
    userRole: result.data.userRole,
    doctorKind: result.data.doctorKind,
  });
  res.redirect(redirectForRole(result.data.userRole));
});

app.post('/logout', (req: Request, res: Response) => {
  clearSession(req, res);
  redirectWithFlash(res, '/', { message: 'Signed out.' });
});

app.get('/register', (req: Request, res: Response) => {
  const session = getSession(req);
  res.render('register', {
    title: 'Register User — HospitalApp (HIS)',
    session,
    flash: getFlash(req),
    roles: getEnumValues(UserRole),
  });
});

app.post('/register', async (req: Request, res: Response) => {
  const username = typeof req.body.username === 'string' ? req.body.username : '';
  const password = typeof req.body.password === 'string' ? req.body.password : '';
  const userRole = (typeof req.body.userRole === 'string' ? req.body.userRole : '') as UserRole;

  const result = await userController.register(username, password, userRole);
  if (!result.ok) {
    redirectWithFlash(res, '/register', { error: result.error });
    return;
  }
  redirectWithFlash(res, '/', { message: result.message });
});

// --- Admin Boundary ---
app.get('/admin', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  const session = getSession(req)!;
  res.render('admin', {
    title: 'Admin Console — HospitalApp (HIS)',
    session,
    flash: getFlash(req),
    oncologists: adminController.listOncologists(),
    surgeons: adminController.listSurgeons(),
    patientFolders: adminController.listPatientFolders(),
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
  redirectWithFlash(res, '/admin', result.ok ? { message: result.message } : { error: result.error });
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
  redirectWithFlash(res, '/admin', result.ok ? { message: result.message } : { error: result.error });
});

app.post('/admin/patient-folders/:id/delete', requireRole(UserRole.ROLE_ADMIN), (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  const result = adminController.deletePatientFolder(id);
  redirectWithFlash(res, '/admin', result.ok ? { message: result.message } : { error: result.error });
});

// --- Receptionist Boundary ---
app.get('/receptionist', requireRole(UserRole.ROLE_RECEPTIONIST), (req: Request, res: Response) => {
  const session = getSession(req)!;
  res.render('receptionist', {
    title: 'Receptionist Desk — HospitalApp (HIS)',
    session,
    flash: getFlash(req),
    patients: receptionistController.listPatients(),
    oncologists: receptionistController.listOncologists(),
  });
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

// --- Doctor Boundary ---
app.get('/doctor', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const user = userDao.findById(session.userId);
  res.render('doctor', {
    title: 'Doctor Portal — HospitalApp (HIS)',
    session,
    flash: getFlash(req),
    doctorKind: user?.doctorKind ?? null,
    patientFolders: doctorController.listPatientFoldersByOncologist(session.userId),
    medicines: doctorController.listMedicines(),
  });
});

app.post('/doctor/patient-folders/tests', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const session = getSession(req)!;
  const result = doctorController.addTestsAndAnamnesisToPatientFolder({
    doctorUserId: session.userId,
    patientIdCode: String(req.body.patientIdCode ?? ''),
    anamnesisInformation: String(req.body.anamnesisInformation ?? ''),
    outsideTestsRaw: String(req.body.outsideTestsRaw ?? ''),
  });
  redirectWithFlash(res, '/doctor', result.ok ? { message: result.message } : { error: result.error });
});

app.post('/doctor/medicines', requireRole(UserRole.ROLE_DOCTOR), (req: Request, res: Response) => {
  const result = doctorController.addMedicineToCatalogue(
    String(req.body.name ?? ''),
    String(req.body.pharmCompany ?? '')
  );
  redirectWithFlash(res, '/doctor', result.ok ? { message: result.message } : { error: result.error });
});

app.listen(PORT, HOST, () => {
  console.log(`HospitalApp (HIS) listening on http://${HOST}:${PORT}`);
});
