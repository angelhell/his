import {
  LevelOfCareer,
  OncologistType,
  PrescriptionStatus,
  SurgeonType,
  UserRole,
} from './entities.js';
import {
  adminController,
  doctorController,
  receptionistController,
  userController,
} from './controllers.js';
import { userDao } from './store.js';

export const DEMO_ACCOUNTS = [
  { roleLabel: 'Admin', username: 'admin', password: 'password123', role: UserRole.ROLE_ADMIN },
  { roleLabel: 'Receptionist', username: 'receptionist', password: 'password123', role: UserRole.ROLE_RECEPTIONIST },
  { roleLabel: 'Doctor (Oncologist)', username: 'doctor', password: 'password123', role: UserRole.ROLE_DOCTOR },
];

export async function seedDemoData(): Promise<void> {
  if (userDao.findByUsername('admin')) return;

  await userController.register('admin', 'password123', UserRole.ROLE_ADMIN, {
    allowAdmin: true,
  });
  await userController.register('receptionist', 'password123', UserRole.ROLE_RECEPTIONIST);

  const elena = await adminController.addNewOncologist({
    username: 'doctor',
    password: 'password123',
    name: 'Elena',
    surname: 'Vance',
    profId: 'ONC-101',
    oncologistType: OncologistType.DOCTOR_TYPE_MEDICAL,
    levelOfCareer: LevelOfCareer.LEVEL_OF_CAREER_SPECIALIST,
  });

  const rohan = await adminController.addNewOncologist({
    username: 'dr.patel',
    password: 'password123',
    name: 'Rohan',
    surname: 'Patel',
    profId: 'ONC-102',
    oncologistType: OncologistType.DOCTOR_TYPE_RADIATION,
    levelOfCareer: LevelOfCareer.LEVEL_OF_CAREER_FELLOW,
  });

  await adminController.addNewSurgeon({
    username: 'dr.kim',
    password: 'password123',
    name: 'Mina',
    surname: 'Kim',
    profId: 'SUR-201',
    surgeonType: SurgeonType.SURGEON_TYPE_GENERAL,
  });

  await adminController.addNewSurgeon({
    username: 'dr.morris',
    password: 'password123',
    name: 'Daniel',
    surname: 'Morris',
    profId: 'SUR-202',
    surgeonType: SurgeonType.SURGEON_TYPE_CARDIOTHORACIC,
  });

  const mPaclitaxel = doctorController.addMedicineToCatalogue('Paclitaxel', 'Bristol Myers Squibb');
  const mCarboplatin = doctorController.addMedicineToCatalogue('Carboplatin', 'Pfizer Oncology');
  const mPembrolizumab = doctorController.addMedicineToCatalogue('Pembrolizumab', 'Merck');
  const mCisplatin = doctorController.addMedicineToCatalogue('Cisplatin', 'Fresenius Kabi');
  const mOndansetron = doctorController.addMedicineToCatalogue('Ondansetron', 'Novartis');
  doctorController.addMedicineToCatalogue('Dexamethasone', 'Sanofi');

  if (!elena.ok || !elena.data || !rohan.ok || !rohan.data) return;
  const elenaId = elena.data.id;
  const rohanId = rohan.data.id;

  const p1 = receptionistController.openNewPatientFolder({
    patientIdCode: 'PT-1042',
    patientName: 'Claire',
    patientSurname: 'Mercer',
    patientBirthDate: '1978-04-12',
    insuranceType: 'PRIVATE',
    patientInsuranceCode: 'ALZ-88412',
    patientInsuranceCompanyName: 'Allianz Care',
    patientFirstVisitDate: '2026-10-14',
    oncologistId: elenaId,
  });

  const p2 = receptionistController.openNewPatientFolder({
    patientIdCode: 'PT-1089',
    patientName: 'Marcus',
    patientSurname: 'Okafor',
    patientBirthDate: '1965-09-03',
    insuranceType: 'NATIONAL',
    patientInsuranceCode: '',
    patientInsuranceCompanyName: '',
    patientFirstVisitDate: '2026-11-02',
    oncologistId: elenaId,
  });

  const p3 = receptionistController.openNewPatientFolder({
    patientIdCode: 'PT-1120',
    patientName: 'Sofia',
    patientSurname: 'Alvarez',
    patientBirthDate: '1984-01-27',
    insuranceType: 'PRIVATE',
    patientInsuranceCode: 'BUP-55209',
    patientInsuranceCompanyName: 'Bupa Global',
    patientFirstVisitDate: '2026-11-19',
    oncologistId: elenaId,
  });

  const p4 = receptionistController.openNewPatientFolder({
    patientIdCode: 'PT-1154',
    patientName: 'Henrik',
    patientSurname: 'Lindholm',
    patientBirthDate: '1959-07-30',
    insuranceType: 'NATIONAL',
    patientInsuranceCode: '',
    patientInsuranceCompanyName: '',
    patientFirstVisitDate: '2026-12-01',
    oncologistId: rohanId,
  });

  if (p1.ok && p1.data) {
    doctorController.addTestsAndAnamnesisToPatientFolder({
      doctorUserId: elenaId,
      folderId: p1.data.folder.id,
      anamnesisInformation:
        'Stage II invasive ductal carcinoma, post-lumpectomy recovery. Mild fatigue following baseline labs; cleared to begin adjuvant chemotherapy cycle 1.',
      outsideTestsRaw: 'LAB-CBC-104, PATH-BIO-088, IMG-MRI-312',
    });
    if (mPaclitaxel.ok && mPaclitaxel.data) {
      doctorController.createPrescription({
        doctorUserId: elenaId,
        folderId: p1.data.folder.id,
        medicineId: mPaclitaxel.data.id,
        dosage: '175 mg/m2 IV',
        frequency: 'Every 21 days',
        duration: '4 cycles',
        notes: 'Administer with premedication protocol; monitor peripheral neuropathy.',
        prescribedAt: '2026-10-20',
        status: PrescriptionStatus.ACTIVE,
      });
    }
    if (mOndansetron.ok && mOndansetron.data) {
      doctorController.createPrescription({
        doctorUserId: elenaId,
        folderId: p1.data.folder.id,
        medicineId: mOndansetron.data.id,
        dosage: '8 mg oral',
        frequency: 'Twice daily PRN',
        duration: '3 days post-infusion',
        notes: 'Antiemetic support after each infusion session.',
        prescribedAt: '2026-10-20',
        status: PrescriptionStatus.ACTIVE,
      });
    }
  }

  if (p2.ok && p2.data) {
    doctorController.addTestsAndAnamnesisToPatientFolder({
      doctorUserId: elenaId,
      folderId: p2.data.folder.id,
      anamnesisInformation:
        'Non-small cell lung carcinoma follow-up. CT chest shows partial response after prior platinum therapy. Renal function stable (eGFR > 70).',
      outsideTestsRaw: 'IMG-CT-210, LAB-RENAL-052',
    });
    if (mPembrolizumab.ok && mPembrolizumab.data) {
      doctorController.createPrescription({
        doctorUserId: elenaId,
        folderId: p2.data.folder.id,
        medicineId: mPembrolizumab.data.id,
        dosage: '200 mg IV',
        frequency: 'Every 3 weeks',
        duration: '6 cycles',
        notes: 'Check thyroid and liver panels prior to every infusion.',
        prescribedAt: '2026-11-08',
        status: PrescriptionStatus.ACTIVE,
      });
    }
    if (mCarboplatin.ok && mCarboplatin.data) {
      doctorController.createPrescription({
        doctorUserId: elenaId,
        folderId: p2.data.folder.id,
        medicineId: mCarboplatin.data.id,
        dosage: 'AUC 5 IV',
        frequency: 'Every 21 days',
        duration: '2 cycles',
        notes: 'Prior induction course completed without grade 3 toxicity.',
        prescribedAt: '2026-09-15',
        status: PrescriptionStatus.COMPLETED,
      });
    }
  }

  if (p3.ok && p3.data) {
    doctorController.addTestsAndAnamnesisToPatientFolder({
      doctorUserId: elenaId,
      folderId: p3.data.folder.id,
      anamnesisInformation:
        'Initial oncology consultation following abnormal lymph node biopsy. Awaiting complete staging PET-CT before finalizing systemic plan.',
      outsideTestsRaw: 'PATH-LN-019, IMG-PET-401',
    });
  }

  if (p4.ok && p4.data) {
    doctorController.addTestsAndAnamnesisToPatientFolder({
      doctorUserId: rohanId,
      folderId: p4.data.folder.id,
      anamnesisInformation:
        'Head and neck squamous cell carcinoma scheduled for concurrent chemoradiation planning. Baseline audiology completed.',
      outsideTestsRaw: 'IMG-CT-299, LAB-AUD-014',
    });
    if (mCisplatin.ok && mCisplatin.data) {
      doctorController.createPrescription({
        doctorUserId: rohanId,
        folderId: p4.data.folder.id,
        medicineId: mCisplatin.data.id,
        dosage: '40 mg/m2 IV',
        frequency: 'Weekly',
        duration: '6 weeks',
        notes: 'Hydration protocol required pre- and post-infusion.',
        prescribedAt: '2026-12-04',
        status: PrescriptionStatus.ACTIVE,
      });
    }
  }
}
