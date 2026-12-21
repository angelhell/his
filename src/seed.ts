import {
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
  LevelOfCareer,
  OncologistType,
  PrescriptionStatus,
  RefillStatus,
  SurgeonType,
  SurgicalCaseStatus,
  UserRole,
  WardType,
} from './entities.js';
import {
  adminController,
  allergyController,
  auditController,
  billingController,
  doctorController,
  inpatientController,
  pharmacyController,
  receptionistController,
  userController,
} from './controllers.js';
import { userDao } from './store.js';

export const DEMO_ACCOUNTS = [
  { roleLabel: 'Admin', username: 'admin', password: 'password123', role: UserRole.ROLE_ADMIN },
  { roleLabel: 'Receptionist', username: 'receptionist', password: 'password123', role: UserRole.ROLE_RECEPTIONIST },
  { roleLabel: 'Oncologist', username: 'doctor', password: 'password123', role: UserRole.ROLE_DOCTOR },
  { roleLabel: 'Surgeon', username: 'dr.kim', password: 'password123', role: UserRole.ROLE_DOCTOR },
];

function dateOffset(daysFromToday: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromToday);
  return d.toISOString().slice(0, 10);
}

function isoOffset(daysFromToday: number, hourUtc = 10, minuteUtc = 15): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromToday);
  d.setUTCHours(hourUtc, minuteUtc, 0, 0);
  return d.toISOString();
}

export async function seedDemoData(): Promise<void> {
  if (userDao.findByUsername('admin')) return;

  await userController.register('admin', 'password123', UserRole.ROLE_ADMIN, {
    allowAdmin: true,
  });
  const receptionistRes = await userController.register(
    'receptionist',
    'password123',
    UserRole.ROLE_RECEPTIONIST
  );
  const receptionistId = receptionistRes.ok && receptionistRes.data ? receptionistRes.data.id : 1;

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

  const mina = await adminController.addNewSurgeon({
    username: 'dr.kim',
    password: 'password123',
    name: 'Mina',
    surname: 'Kim',
    profId: 'SUR-201',
    surgeonType: SurgeonType.SURGEON_TYPE_GENERAL,
  });

  const daniel = await adminController.addNewSurgeon({
    username: 'dr.morris',
    password: 'password123',
    name: 'Daniel',
    surname: 'Morris',
    profId: 'SUR-202',
    surgeonType: SurgeonType.SURGEON_TYPE_CARDIOTHORACIC,
  });

  const mPaclitaxel = doctorController.addMedicineToCatalogue('Paclitaxel', 'Bristol Myers Squibb', {
    sku: 'RX-PAC-001',
    stockQty: 14,
    reorderLevel: 6,
    unitLabel: 'vial',
    lotNumber: 'LOT-26A-104',
    expiryDate: dateOffset(240),
    contraindications: ['taxane', 'paclitaxel'],
  });
  const mCarboplatin = doctorController.addMedicineToCatalogue('Carboplatin', 'Pfizer Oncology', {
    sku: 'RX-CAR-002',
    stockQty: 4,
    reorderLevel: 6,
    unitLabel: 'vial',
    lotNumber: 'LOT-26B-219',
    expiryDate: dateOffset(180),
    contraindications: ['platinum', 'carboplatin'],
  });
  const mPembrolizumab = doctorController.addMedicineToCatalogue('Pembrolizumab', 'Merck', {
    sku: 'RX-PEM-003',
    stockQty: 3,
    reorderLevel: 4,
    unitLabel: 'vial',
    lotNumber: 'LOT-26C-301',
    expiryDate: dateOffset(35),
    contraindications: ['checkpoint', 'pd-1'],
  });
  const mCisplatin = doctorController.addMedicineToCatalogue('Cisplatin', 'Fresenius Kabi', {
    sku: 'RX-CIS-004',
    stockQty: 0,
    reorderLevel: 5,
    unitLabel: 'vial',
    lotNumber: 'LOT-26D-088',
    expiryDate: dateOffset(120),
    contraindications: ['platinum', 'cisplatin'],
  });
  const mOndansetron = doctorController.addMedicineToCatalogue('Ondansetron', 'Novartis', {
    sku: 'RX-OND-005',
    stockQty: 42,
    reorderLevel: 10,
    unitLabel: 'pack',
    lotNumber: 'LOT-26E-552',
    expiryDate: dateOffset(310),
    contraindications: ['5-ht3', 'serotonin'],
  });
  doctorController.addMedicineToCatalogue('Dexamethasone', 'Sanofi', {
    sku: 'RX-DEX-006',
    stockQty: 28,
    reorderLevel: 8,
    unitLabel: 'vial',
    lotNumber: 'LOT-26F-610',
    expiryDate: dateOffset(275),
    contraindications: ['corticosteroid', 'steroid'],
  });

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
    patientFirstVisitDate: dateOffset(-45),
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
    patientFirstVisitDate: dateOffset(-32),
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
    patientFirstVisitDate: dateOffset(-12),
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
    patientFirstVisitDate: dateOffset(-18),
    oncologistId: rohanId,
  });

  // Patient allergy profiles for live prescription safety checking
  allergyController.addAllergy({
    patientIdCode: 'PT-1042',
    substance: 'Taxane',
    reaction: 'Mild rash & tingling during prior exposure',
    severity: AllergySeverity.MODERATE,
  });
  allergyController.addAllergy({
    patientIdCode: 'PT-1089',
    substance: 'Platinum',
    reaction: 'Anaphylactic reaction requiring epinephrine',
    severity: AllergySeverity.SEVERE,
  });
  allergyController.addAllergy({
    patientIdCode: 'PT-1120',
    substance: 'Penicillin',
    reaction: 'Localized hives',
    severity: AllergySeverity.MILD,
  });
  allergyController.addAllergy({
    patientIdCode: 'PT-1154',
    substance: 'Sulfonamides',
    reaction: 'Maculopapular rash',
    severity: AllergySeverity.MODERATE,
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
        prescribedAt: dateOffset(-35),
        status: PrescriptionStatus.ACTIVE,
        refillsTotal: 3,
        refillsUsed: 1,
        skipAutoQueue: true,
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
        prescribedAt: dateOffset(-35),
        status: PrescriptionStatus.ACTIVE,
        refillsTotal: 3,
        refillsUsed: 1,
        refillStatus: RefillStatus.REQUESTED,
        refillRequestedAt: dateOffset(-1),
        refillRequestNote: 'Patient requested Cycle 2 antiemetic refill prior to next infusion.',
        skipAutoQueue: true,
      });
    }

    // Visit timeline for Claire Mercer
    receptionistController.createAppointment({
      createdByUserId: receptionistId,
      folderId: p1.data.folder.id,
      scheduledDate: dateOffset(-35),
      scheduledTime: '09:30',
      type: AppointmentType.INITIAL_CONSULTATION,
      reason: 'Post-lumpectomy oncology intake and treatment planning',
      visitNotes:
        'Reviewed pathology (PATH-BIO-088) and MRI. Initiated adjuvant Paclitaxel plan; baseline CBC acceptable.',
      status: AppointmentStatus.COMPLETED,
    });
    receptionistController.createAppointment({
      createdByUserId: receptionistId,
      folderId: p1.data.folder.id,
      scheduledDate: dateOffset(-14),
      scheduledTime: '11:00',
      type: AppointmentType.INFUSION_SESSION,
      reason: 'Cycle 1 Paclitaxel infusion and symptom check',
      visitNotes:
        'Tolerated infusion well with standard premedication. Mild grade 1 fatigue reported; continue Ondansetron PRN.',
      status: AppointmentStatus.COMPLETED,
    });
    receptionistController.createAppointment({
      createdByUserId: receptionistId,
      folderId: p1.data.folder.id,
      scheduledDate: dateOffset(7),
      scheduledTime: '10:30',
      type: AppointmentType.INFUSION_SESSION,
      reason: 'Cycle 2 Paclitaxel infusion',
      visitNotes: '',
      status: AppointmentStatus.SCHEDULED,
    });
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
        prescribedAt: dateOffset(-24),
        status: PrescriptionStatus.ACTIVE,
        refillsTotal: 5,
        refillsUsed: 1,
        skipAutoQueue: true,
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
        prescribedAt: dateOffset(-60),
        status: PrescriptionStatus.COMPLETED,
        refillsTotal: 0,
        refillsUsed: 0,
        safetyOverrideReason: 'Desensitization protocol documented prior to allergy update.',
        skipAutoQueue: true,
      });
    }

    receptionistController.createAppointment({
      createdByUserId: receptionistId,
      folderId: p2.data.folder.id,
      scheduledDate: dateOffset(-21),
      scheduledTime: '14:00',
      type: AppointmentType.LAB_REVIEW,
      reason: 'Renal and thyroid panel clearance before Pembrolizumab',
      visitNotes: 'eGFR 74, TSH within range. Cleared for immunotherapy cycle.',
      status: AppointmentStatus.COMPLETED,
    });
    receptionistController.createAppointment({
      createdByUserId: receptionistId,
      folderId: p2.data.folder.id,
      scheduledDate: dateOffset(2),
      scheduledTime: '09:00',
      type: AppointmentType.FOLLOW_UP,
      reason: 'CT chest response review and cycle 2 clearance',
      visitNotes: '',
      status: AppointmentStatus.SCHEDULED,
    });
  }

  if (p3.ok && p3.data) {
    doctorController.addTestsAndAnamnesisToPatientFolder({
      doctorUserId: elenaId,
      folderId: p3.data.folder.id,
      anamnesisInformation:
        'Initial oncology consultation following abnormal lymph node biopsy. Awaiting complete staging PET-CT before finalizing systemic plan.',
      outsideTestsRaw: 'PATH-LN-019, IMG-PET-401',
    });

    receptionistController.createAppointment({
      createdByUserId: receptionistId,
      folderId: p3.data.folder.id,
      scheduledDate: dateOffset(-5),
      scheduledTime: '15:30',
      type: AppointmentType.INITIAL_CONSULTATION,
      reason: 'Lymph node biopsy review',
      visitNotes: '',
      status: AppointmentStatus.CANCELLED,
    });
    receptionistController.createAppointment({
      createdByUserId: receptionistId,
      folderId: p3.data.folder.id,
      scheduledDate: dateOffset(0),
      scheduledTime: '13:30',
      type: AppointmentType.FOLLOW_UP,
      reason: 'Rescheduled staging PET-CT consultation',
      visitNotes: '',
      status: AppointmentStatus.SCHEDULED,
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
        prescribedAt: dateOffset(-10),
        status: PrescriptionStatus.ACTIVE,
        refillsTotal: 5,
        refillsUsed: 0,
        skipAutoQueue: true,
      });
    }

    receptionistController.createAppointment({
      createdByUserId: receptionistId,
      folderId: p4.data.folder.id,
      scheduledDate: dateOffset(-10),
      scheduledTime: '10:00',
      type: AppointmentType.INITIAL_CONSULTATION,
      reason: 'Chemoradiation planning and audiology review',
      visitNotes: 'Baseline hearing preserved. Hydration schedule documented for weekly Cisplatin.',
      status: AppointmentStatus.COMPLETED,
    });
    receptionistController.createAppointment({
      createdByUserId: receptionistId,
      folderId: p4.data.folder.id,
      scheduledDate: dateOffset(4),
      scheduledTime: '11:30',
      type: AppointmentType.LAB_REVIEW,
      reason: 'Pre-chemoradiation blood count and electrolyte check',
      visitNotes: '',
      status: AppointmentStatus.SCHEDULED,
    });
  }

  // Realistic surgical referrals and cases
  if (mina.ok && mina.data && daniel.ok && daniel.data) {
    const minaId = mina.data.id;
    const danielId = daniel.data.id;

    if (p1.ok && p1.data) {
      doctorController.createSurgicalReferral({
        referringOncologistId: elenaId,
        folderId: p1.data.folder.id,
        surgeonId: minaId,
        procedureName: 'Port-a-Cath Vascular Access Placement',
        referralReason: 'Indwelling central venous access prior to adjuvant Paclitaxel cycles.',
        scheduledDate: dateOffset(-28),
        operatingRoom: 'OR-2',
        preOpNotes: 'Coagulation panel normal, no prior right subclavian catheterization.',
        postOpNotes: 'Uncomplicated right chest port placement confirmed via fluoroscopy. Ready for cycle 1.',
        status: SurgicalCaseStatus.COMPLETED,
        createdAt: dateOffset(-33),
      });
    }

    if (p2.ok && p2.data) {
      doctorController.createSurgicalReferral({
        referringOncologistId: elenaId,
        folderId: p2.data.folder.id,
        surgeonId: danielId,
        procedureName: 'VATS Wedge Resection Evaluation',
        referralReason: 'Residual solitary right upper lobe nodule following partial response on CT chest.',
        scheduledDate: dateOffset(9),
        operatingRoom: 'OR-3',
        preOpNotes: 'Pulmonary function tests and cardiology clearance complete. NPO after midnight.',
        postOpNotes: '',
        status: SurgicalCaseStatus.SCHEDULED,
        createdAt: dateOffset(-12),
      });
    }

    if (p3.ok && p3.data) {
      doctorController.createSurgicalReferral({
        referringOncologistId: elenaId,
        folderId: p3.data.folder.id,
        surgeonId: minaId,
        procedureName: 'Excisional Cervical Lymph Node Biopsy',
        referralReason: 'Core biopsy inconclusive for definitive subtyping; excisional specimen requested.',
        scheduledDate: dateOffset(6),
        operatingRoom: 'OR-1',
        preOpNotes: 'Anesthesia consult pending final PET-CT review.',
        postOpNotes: '',
        status: SurgicalCaseStatus.PRE_OP,
        createdAt: dateOffset(-6),
      });
    }

    if (p4.ok && p4.data) {
      doctorController.createSurgicalReferral({
        referringOncologistId: rohanId,
        folderId: p4.data.folder.id,
        surgeonId: minaId,
        procedureName: 'Prophylactic PEG Tube Placement',
        referralReason: 'Nutritional support planning ahead of concurrent chemoradiation.',
        scheduledDate: '',
        operatingRoom: '',
        preOpNotes: '',
        postOpNotes: '',
        status: SurgicalCaseStatus.REFERRED,
        createdAt: dateOffset(-3),
      });
    }
  }

  // Structured diagnostic test orders and results (aligned with folder catalogue codes)
  if (p1.ok && p1.data) {
    doctorController.createDiagnosticTest({
      doctorUserId: elenaId,
      folderId: p1.data.folder.id,
      catalogueNumber: 'LAB-CBC-104',
      testName: 'Complete Blood Count w/ Differential',
      category: DiagnosticTestCategory.LAB,
      status: DiagnosticTestStatus.COMPLETED,
      orderedAt: dateOffset(-36),
      resultDate: dateOffset(-35),
      resultSummary: 'WBC 6.1, ANC 3.9, Hgb 12.6, Plt 240 — cleared for cycle 1 Paclitaxel.',
      abnormalFlag: false,
    });
    doctorController.createDiagnosticTest({
      doctorUserId: elenaId,
      folderId: p1.data.folder.id,
      catalogueNumber: 'PATH-BIO-088',
      testName: 'Breast Lumpectomy Pathology & Receptor Panel',
      category: DiagnosticTestCategory.PATHOLOGY,
      status: DiagnosticTestStatus.FLAGGED,
      orderedAt: dateOffset(-44),
      resultDate: dateOffset(-40),
      resultSummary: 'ER+ (90%), PR+ (75%), HER2-negative, clear margins (>2 mm). Ki-67 elevated at 28%.',
      abnormalFlag: true,
    });
    doctorController.createDiagnosticTest({
      doctorUserId: elenaId,
      folderId: p1.data.folder.id,
      catalogueNumber: 'IMG-MRI-312',
      testName: 'Bilateral Contrast Breast MRI',
      category: DiagnosticTestCategory.IMAGING,
      status: DiagnosticTestStatus.COMPLETED,
      orderedAt: dateOffset(-42),
      resultDate: dateOffset(-38),
      resultSummary: 'No contralateral lesions or residual enhancement post-lumpectomy.',
      abnormalFlag: false,
    });
  }

  if (p2.ok && p2.data) {
    doctorController.createDiagnosticTest({
      doctorUserId: elenaId,
      folderId: p2.data.folder.id,
      catalogueNumber: 'IMG-CT-210',
      testName: 'Chest CT w/ Contrast (Restaging)',
      category: DiagnosticTestCategory.IMAGING,
      status: DiagnosticTestStatus.COMPLETED,
      orderedAt: dateOffset(-26),
      resultDate: dateOffset(-24),
      resultSummary: 'Right upper lobe lesion decreased from 3.4 cm to 1.8 cm (partial response).',
      abnormalFlag: false,
    });
    doctorController.createDiagnosticTest({
      doctorUserId: elenaId,
      folderId: p2.data.folder.id,
      catalogueNumber: 'LAB-RENAL-052',
      testName: 'Renal & Thyroid Clearance Panel',
      category: DiagnosticTestCategory.LAB,
      status: DiagnosticTestStatus.COMPLETED,
      orderedAt: dateOffset(-22),
      resultDate: dateOffset(-21),
      resultSummary: 'Creatinine 1.0 mg/dL, eGFR 74, TSH 2.1 mIU/L. Cleared for Pembrolizumab.',
      abnormalFlag: false,
    });
  }

  if (p3.ok && p3.data) {
    doctorController.createDiagnosticTest({
      doctorUserId: elenaId,
      folderId: p3.data.folder.id,
      catalogueNumber: 'PATH-LN-019',
      testName: 'Cervical Lymph Node Core Biopsy',
      category: DiagnosticTestCategory.PATHOLOGY,
      status: DiagnosticTestStatus.FLAGGED,
      orderedAt: dateOffset(-11),
      resultDate: dateOffset(-7),
      resultSummary: 'Atypical lymphoid infiltrate — inconclusive for definitive subtyping; excisional biopsy recommended.',
      abnormalFlag: true,
    });
    doctorController.createDiagnosticTest({
      doctorUserId: elenaId,
      folderId: p3.data.folder.id,
      catalogueNumber: 'IMG-PET-401',
      testName: 'Whole-Body FDG PET-CT Staging',
      category: DiagnosticTestCategory.IMAGING,
      status: DiagnosticTestStatus.PENDING_REVIEW,
      orderedAt: dateOffset(-4),
      resultDate: dateOffset(-1),
      resultSummary: 'Images acquired; awaiting nuclear medicine addendum prior to excision.',
      abnormalFlag: false,
    });
  }

  if (p4.ok && p4.data) {
    doctorController.createDiagnosticTest({
      doctorUserId: rohanId,
      folderId: p4.data.folder.id,
      catalogueNumber: 'IMG-CT-299',
      testName: 'Neck & Chest CT Radiation Planning',
      category: DiagnosticTestCategory.IMAGING,
      status: DiagnosticTestStatus.COMPLETED,
      orderedAt: dateOffset(-14),
      resultDate: dateOffset(-12),
      resultSummary: 'Baseline planning contours approved for IMRT target volumes.',
      abnormalFlag: false,
    });
    doctorController.createDiagnosticTest({
      doctorUserId: rohanId,
      folderId: p4.data.folder.id,
      catalogueNumber: 'LAB-AUD-014',
      testName: 'Baseline Audiology Evaluation',
      category: DiagnosticTestCategory.LAB,
      status: DiagnosticTestStatus.COMPLETED,
      orderedAt: dateOffset(-12),
      resultDate: dateOffset(-10),
      resultSummary: 'Bilateral hearing within normal limits prior to weekly Cisplatin.',
      abnormalFlag: false,
    });
    doctorController.createDiagnosticTest({
      doctorUserId: rohanId,
      folderId: p4.data.folder.id,
      catalogueNumber: 'MOL-HPV-007',
      testName: 'p16 / HPV Molecular Assay',
      category: DiagnosticTestCategory.MOLECULAR,
      status: DiagnosticTestStatus.ORDERED,
      orderedAt: dateOffset(-1),
      resultDate: '',
      resultSummary: '',
      abnormalFlag: false,
    });
  }

  // Billing & insurance claims across all 4 patients and claim statuses
  if (p1.ok && p1.data) {
    billingController.createClaim({
      createdByUserId: receptionistId,
      folderId: p1.data.folder.id,
      serviceDate: dateOffset(-35),
      category: BillingCategory.CONSULTATION,
      description: 'Post-lumpectomy oncology intake & pathology review',
      amountRaw: '380.00',
      insuranceCoveredRaw: '320.00',
      status: ClaimStatus.PAID,
      submittedDate: dateOffset(-34),
      resolvedDate: dateOffset(-20),
      notes: 'Allianz Care remittance received; patient co-pay settled at desk.',
    });
    billingController.createClaim({
      createdByUserId: receptionistId,
      folderId: p1.data.folder.id,
      serviceDate: dateOffset(-28),
      category: BillingCategory.SURGERY,
      description: 'Port-a-Cath Vascular Access Placement (OR-2)',
      amountRaw: '6200.00',
      insuranceCoveredRaw: '5450.00',
      status: ClaimStatus.APPROVED,
      submittedDate: dateOffset(-26),
      resolvedDate: dateOffset(-10),
      notes: 'Pre-authorized surgical claim approved; payer EFT scheduled.',
    });
    billingController.createClaim({
      createdByUserId: receptionistId,
      folderId: p1.data.folder.id,
      serviceDate: dateOffset(-14),
      category: BillingCategory.INFUSION,
      description: 'Cycle 1 Paclitaxel 175 mg/m2 IV infusion & premedication',
      amountRaw: '4850.00',
      insuranceCoveredRaw: '4200.00',
      status: ClaimStatus.SUBMITTED,
      submittedDate: dateOffset(-12),
      notes: 'Submitted with cycle 1 infusion chart and CBC clearance (LAB-CBC-104).',
    });
  }

  if (p2.ok && p2.data) {
    billingController.createClaim({
      createdByUserId: receptionistId,
      folderId: p2.data.folder.id,
      serviceDate: dateOffset(-24),
      category: BillingCategory.PHARMACY,
      description: 'Pembrolizumab 200 mg IV immunotherapy supply',
      amountRaw: '8400.00',
      insuranceCoveredRaw: '8400.00',
      status: ClaimStatus.PAID,
      submittedDate: dateOffset(-23),
      resolvedDate: dateOffset(-9),
      notes: 'Full national oncology formulary reimbursement completed.',
    });
    billingController.createClaim({
      createdByUserId: receptionistId,
      folderId: p2.data.folder.id,
      serviceDate: dateOffset(-22),
      category: BillingCategory.DIAGNOSTICS,
      description: 'Contrast Chest CT Restaging & Renal/Thyroid Panel',
      amountRaw: '1240.00',
      insuranceCoveredRaw: '1100.00',
      status: ClaimStatus.APPROVED,
      submittedDate: dateOffset(-21),
      resolvedDate: dateOffset(-8),
      notes: 'Approved against IMG-CT-210 and LAB-RENAL-052.',
    });
  }

  if (p3.ok && p3.data) {
    billingController.createClaim({
      createdByUserId: receptionistId,
      folderId: p3.data.folder.id,
      serviceDate: dateOffset(-4),
      category: BillingCategory.DIAGNOSTICS,
      description: 'Whole-Body FDG PET-CT Staging (IMG-PET-401)',
      amountRaw: '1950.00',
      insuranceCoveredRaw: '0.00',
      status: ClaimStatus.DENIED,
      submittedDate: dateOffset(-3),
      resolvedDate: dateOffset(-1),
      notes: 'Payer requested final nuclear medicine addendum before appeal.',
    });
    billingController.createClaim({
      createdByUserId: receptionistId,
      folderId: p3.data.folder.id,
      serviceDate: dateOffset(-11),
      category: BillingCategory.DIAGNOSTICS,
      description: 'Cervical Lymph Node Core Biopsy Pathology (PATH-LN-019)',
      amountRaw: '760.00',
      insuranceCoveredRaw: '608.00',
      status: ClaimStatus.SUBMITTED,
      submittedDate: dateOffset(-9),
      notes: 'Awaiting Bupa Global adjudication.',
    });
  }

  if (p4.ok && p4.data) {
    billingController.createClaim({
      createdByUserId: receptionistId,
      folderId: p4.data.folder.id,
      serviceDate: dateOffset(-10),
      category: BillingCategory.PHARMACY,
      description: 'Weekly Cisplatin 40 mg/m2 & hydration protocol (Draft)',
      amountRaw: '1120.00',
      insuranceCoveredRaw: '1008.00',
      status: ClaimStatus.DRAFT,
      notes: 'Hold until pre-chemoradiation lab review completes.',
    });
  }

  // Inpatient wards, beds, and admissions (1 discharged w/ summary + 2 active)
  const bOnc101 = inpatientController.addBed({
    bedCode: 'ONC-101',
    ward: WardType.ONCOLOGY,
    roomNumber: '101-A',
    notes: 'Private negative-pressure room',
  });
  inpatientController.addBed({
    bedCode: 'ONC-102',
    ward: WardType.ONCOLOGY,
    roomNumber: '102-A',
    notes: 'Telemetry ready',
  });
  inpatientController.addBed({
    bedCode: 'ONC-103',
    ward: WardType.ONCOLOGY,
    roomNumber: '103-B',
  });
  const bSur201 = inpatientController.addBed({
    bedCode: 'SUR-201',
    ward: WardType.SURGICAL,
    roomNumber: '201-A',
    notes: 'Post-op monitoring bay',
  });
  const bSur202 = inpatientController.addBed({
    bedCode: 'SUR-202',
    ward: WardType.SURGICAL,
    roomNumber: '202-A',
    notes: 'Cardiothoracic step-down',
  });
  inpatientController.addBed({
    bedCode: 'ICU-301',
    ward: WardType.ICU,
    roomNumber: '301-1',
    notes: 'Ventilator & central line station',
  });
  inpatientController.addBed({
    bedCode: 'INF-401',
    ward: WardType.INFUSION_DAY,
    roomNumber: 'Bay 1',
    notes: 'Recliner chair with infusion pump',
  });
  inpatientController.addBed({
    bedCode: 'INF-402',
    ward: WardType.INFUSION_DAY,
    roomNumber: 'Bay 2',
    status: BedStatus.CLEANING,
    notes: 'Sanitizing after afternoon cycle',
  });

  if (p1.ok && p1.data && bSur201.ok && bSur201.data) {
    const adm1 = inpatientController.admitPatient({
      folderId: p1.data.folder.id,
      bedId: bSur201.data.id,
      attendingDoctorId: mina.ok && mina.data ? mina.data.id : elenaId,
      admittedAt: dateOffset(-28),
      expectedDischargeDate: dateOffset(-27),
      admittingDiagnosis: 'Indwelling Port-a-Cath vascular access placement and post-op observation.',
      wardNotes: 'Fluoroscopy confirmed distal SVC catheter tip position. Vitals stable overnight; minimal incision tenderness.',
    });
    if (adm1.ok && adm1.data) {
      inpatientController.dischargePatient({
        admissionId: adm1.data.id,
        dischargedAt: dateOffset(-27),
        dischargeSummary:
          'Patient underwent uncomplicated right chest Port-a-Cath placement under conscious sedation in OR-2. Post-procedure chest radiograph confirmed proper tip position with no pneumothorax. Tolerating oral diet, ambulating independently, and pain well controlled.',
        dischargeInstructions:
          'Keep sterile dressing clean and dry for 48 hours. Avoid lifting > 5 kg with the right arm for 7 days. Call oncology triage immediately for fever >= 38.0 C, swelling, or redness at the port pocket.',
        dischargeMedications:
          'Acetaminophen 500 mg PO every 6 hours PRN pain (max 3 days); continue Ondansetron 8 mg PO twice daily PRN prior to chemotherapy cycle 1.',
        followUpPlan:
          'Follow up with Dr. Elena Vance for Cycle 1 Paclitaxel infusion and wound inspection at infusion clinic.',
      });
      inpatientController.updateBedStatus({
        bedId: bSur201.data.id,
        status: BedStatus.AVAILABLE,
        notes: 'Post-op monitoring bay',
      });
    }
  }

  if (p3.ok && p3.data && bOnc101.ok && bOnc101.data) {
    inpatientController.admitPatient({
      folderId: p3.data.folder.id,
      bedId: bOnc101.data.id,
      attendingDoctorId: elenaId,
      admittedAt: dateOffset(-1),
      expectedDischargeDate: dateOffset(2),
      admittingDiagnosis: 'Inpatient staging workup and cervical lymph node biopsy monitoring.',
      wardNotes: 'Awaiting nuclear medicine PET-CT addendum (IMG-PET-401). Pain controlled, afebrile, oral intake adequate.',
    });
  }

  if (p2.ok && p2.data && bSur202.ok && bSur202.data) {
    inpatientController.admitPatient({
      folderId: p2.data.folder.id,
      bedId: bSur202.data.id,
      attendingDoctorId: daniel.ok && daniel.data ? daniel.data.id : elenaId,
      admittedAt: dateOffset(0),
      expectedDischargeDate: dateOffset(5),
      admittingDiagnosis: 'Pre-operative pulmonary optimization for VATS wedge resection.',
      wardNotes: 'Incentive spirometry coaching underway. Cardiology cleared; continue bronchodilators per protocol.',
    });
  }

  // Seed Pharmacy dispensing queue (1 dispensed, 1 ready, 2 pending incl. low/out-of-stock)
  pharmacyController.createDispenseOrder({
    prescriptionId: 1,
    quantity: 1,
    status: DispensingStatus.DISPENSED,
    notes: 'Cycle 1 Paclitaxel dispensed with premedication kit.',
    createdAt: dateOffset(-14),
  });
  pharmacyController.createDispenseOrder({
    prescriptionId: 2,
    quantity: 1,
    status: DispensingStatus.READY,
    notes: 'Packaged at outpatient pharmacy window #2.',
    createdAt: dateOffset(-1),
  });
  pharmacyController.createDispenseOrder({
    prescriptionId: 3,
    quantity: 1,
    status: DispensingStatus.PENDING,
    notes: 'Low stock alert — verify Pembrolizumab lot before cycle 2.',
    createdAt: dateOffset(0),
  });
  pharmacyController.createDispenseOrder({
    prescriptionId: 5,
    quantity: 1,
    status: DispensingStatus.ON_HOLD,
    notes: 'Hold pending Cisplatin restock delivery (0 vials on hand).',
    createdAt: dateOffset(0),
  });

  // Initial audit trail entries so the Admin Audit Log is populated on startup
  const seededLogs = [
    {
      days: -35, h: 8, m: 40,
      userId: 1, username: 'admin', role: 'Admin',
      category: AuditCategory.ADMIN, action: 'SPECIALIST_CREATED',
      summary: 'Provisioned specialist roster (Dr. Vance, Dr. Patel, Dr. Kim, Dr. Morris).',
      targetLabel: 'Specialists',
    },
    {
      days: -33, h: 10, m: 15,
      userId: elenaId, username: 'doctor', role: 'Oncologist',
      category: AuditCategory.SURGERY, action: 'REFERRAL_CREATED',
      summary: 'Referred Port-a-Cath Vascular Access Placement to Dr. Mina Kim.',
      targetLabel: 'Case #1 · PT-1042',
    },
    {
      days: -28, h: 15, m: 50,
      userId: mina.ok && mina.data ? mina.data.id : null, username: 'dr.kim', role: 'Surgeon',
      category: AuditCategory.SURGERY, action: 'CASE_UPDATED',
      summary: 'Completed Port-a-Cath placement in OR-2 and recorded post-op fluoroscopy confirmation.',
      targetLabel: 'Case #1 · PT-1042',
    },
    {
      days: -24, h: 11, m: 20,
      userId: elenaId, username: 'doctor', role: 'Oncologist',
      category: AuditCategory.PRESCRIPTION, action: 'RX_ISSUED',
      summary: 'Prescribed Pembrolizumab 200 mg IV every 3 weeks (6 cycles).',
      targetLabel: 'Folder #2 · PT-1089',
    },
    {
      days: -12, h: 9, m: 30,
      userId: elenaId, username: 'doctor', role: 'Oncologist',
      category: AuditCategory.SURGERY, action: 'CASE_SCHEDULED',
      summary: 'Referred VATS Wedge Resection Evaluation to Dr. Daniel Morris (OR-3).',
      targetLabel: 'Case #2 · PT-1089',
    },
    {
      days: -7, h: 16, m: 10,
      userId: elenaId, username: 'doctor', role: 'Oncologist',
      category: AuditCategory.DIAGNOSTICS, action: 'RESULT_FLAGGED',
      summary: 'Marked PATH-LN-019 core biopsy as Flagged — inconclusive subtyping.',
      targetLabel: 'Folder #3 · PT-1120',
    },
    {
      days: -5, h: 14, m: 5,
      userId: receptionistId, username: 'receptionist', role: 'Receptionist',
      category: AuditCategory.APPOINTMENT, action: 'STATUS_UPDATED',
      summary: 'Marked initial consultation cancelled and rebooked staging PET-CT follow-up.',
      targetLabel: 'Folder #3 · PT-1120',
    },
    {
      days: -3, h: 13, m: 25,
      userId: rohanId, username: 'dr.patel', role: 'Oncologist',
      category: AuditCategory.SURGERY, action: 'REFERRAL_CREATED',
      summary: 'Referred Prophylactic PEG Tube Placement to Dr. Mina Kim.',
      targetLabel: 'Case #4 · PT-1154',
    },
    {
      days: -1, h: 11, m: 45,
      userId: elenaId, username: 'doctor', role: 'Oncologist',
      category: AuditCategory.DIAGNOSTICS, action: 'RESULT_UPDATED',
      summary: 'Updated IMG-PET-401 status to Pending Review awaiting nuclear medicine addendum.',
      targetLabel: 'Folder #3 · PT-1120',
    },
    {
      days: -1, h: 15, m: 12,
      userId: rohanId, username: 'dr.patel', role: 'Oncologist',
      category: AuditCategory.DIAGNOSTICS, action: 'ORDER_CREATED',
      summary: 'Ordered MOL-HPV-007 (p16 / HPV Molecular Assay).',
      targetLabel: 'Folder #4 · PT-1154',
    },
    {
      days: -27, h: 11, m: 20,
      userId: mina.ok && mina.data ? mina.data.id : null, username: 'dr.kim', role: 'Surgeon',
      category: AuditCategory.INPATIENT, action: 'PATIENT_DISCHARGED',
      summary: 'Discharged ADM-2026-001 from SUR-201 with Port-a-Cath discharge summary.',
      targetLabel: 'ADM-2026-001 · PT-1042',
    },
    {
      days: -1, h: 16, m: 30,
      userId: receptionistId, username: 'receptionist', role: 'Receptionist',
      category: AuditCategory.BILLING, action: 'CLAIM_DENIED',
      summary: 'Recorded Bupa Global denial on PET-CT claim pending nuclear medicine addendum.',
      targetLabel: 'CLM · PT-1120',
    },
    {
      days: -1, h: 17, m: 10,
      userId: receptionistId, username: 'receptionist', role: 'Receptionist',
      category: AuditCategory.PRESCRIPTION, action: 'REFILL_REQUESTED',
      summary: 'Submitted refill request for Ondansetron 8 mg oral (Cycle 2 support).',
      targetLabel: 'Folder #1 · PT-1042',
    },
    {
      days: 0, h: 8, m: 25,
      userId: receptionistId, username: 'receptionist', role: 'Receptionist',
      category: AuditCategory.INPATIENT, action: 'PATIENT_ADMITTED',
      summary: 'Admitted Marcus Okafor (PT-1089) to SUR-202 under Dr. Daniel Morris.',
      targetLabel: 'ADM-2026-003 · PT-1089',
    },
    {
      days: 0, h: 9, m: 5,
      userId: 1, username: 'admin', role: 'Admin',
      category: AuditCategory.BILLING, action: 'CLAIM_APPROVED',
      summary: 'Verified Port-a-Cath surgical claim approval ($6,200.00; $5,450.00 covered).',
      targetLabel: 'CLM · PT-1042',
    },
    {
      days: 0, h: 9, m: 22,
      userId: receptionistId, username: 'receptionist', role: 'Receptionist',
      category: AuditCategory.PATIENT, action: 'ALLERGY_ADDED',
      summary: 'Documented severe Platinum allergy (anaphylaxis) on Marcus Okafor.',
      targetLabel: 'PT-1089',
    },
    {
      days: 0, h: 9, m: 40,
      userId: elenaId, username: 'doctor', role: 'Oncologist',
      category: AuditCategory.PHARMACY, action: 'STOCK_ALERT',
      summary: 'Flagged Cisplatin (OUT OF STOCK) and Pembrolizumab / Carboplatin (LOW STOCK).',
      targetLabel: 'Pharmacy Inventory',
    },
    {
      days: 0, h: 10, m: 5,
      userId: receptionistId, username: 'receptionist', role: 'Receptionist',
      category: AuditCategory.PHARMACY, action: 'DISPENSE_READY',
      summary: 'Staged Ondansetron 8 mg oral refill pack for outpatient pickup.',
      targetLabel: 'Dispense #2 · PT-1042',
    },
  ];

  for (const entry of seededLogs) {
    auditController.record({
      actorUserId: entry.userId,
      actorUsername: entry.username,
      actorRole: entry.role,
      category: entry.category,
      action: entry.action,
      summary: entry.summary,
      targetLabel: entry.targetLabel,
      timestamp: isoOffset(entry.days, entry.h, entry.m),
    });
  }
}
