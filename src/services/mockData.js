// Realistic demo data for an Indian retail pharmacy, generated relative to
// today so expiry and sales figures always look current. Deterministic: the
// same seed always produces the same store. Nothing here is real customer data.
import { DAY, round2, startOfDay } from '../utils/format';
import { billTotals, formatInvoiceNo } from '../utils/billing';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// name, brand, generic, category, form, strength, manufacturer, schedule, gst, unit, pack, mrp, minStock
const CATALOG = [
  ['Paracetamol 500mg', 'Crocin Advance', 'Paracetamol', 'Analgesic', 'Tablet', '500 mg', 'Haleon', 'OTC', 5, 'strip', '15 tablets', 34.5, 40],
  ['Paracetamol 650mg', 'Dolo 650', 'Paracetamol', 'Analgesic', 'Tablet', '650 mg', 'Micro Labs', 'OTC', 5, 'strip', '15 tablets', 33.6, 60],
  ['Azithromycin 500mg', 'Azithral 500', 'Azithromycin', 'Antibiotic', 'Tablet', '500 mg', 'Alembic', 'H', 5, 'strip', '5 tablets', 132.0, 15],
  ['Amoxicillin + Clavulanic Acid', 'Augmentin 625 Duo', 'Amoxicillin 500mg + Clavulanic acid 125mg', 'Antibiotic', 'Tablet', '625 mg', 'GSK', 'H', 5, 'strip', '10 tablets', 223.5, 15],
  ['Cefixime 200mg', 'Taxim-O 200', 'Cefixime', 'Antibiotic', 'Tablet', '200 mg', 'Alkem', 'H1', 5, 'strip', '10 tablets', 109.0, 10],
  ['Pantoprazole 40mg', 'Pan 40', 'Pantoprazole', 'Gastro', 'Tablet', '40 mg', 'Alkem', 'H', 5, 'strip', '15 tablets', 155.0, 30],
  ['Pantoprazole + Domperidone', 'Pan-D', 'Pantoprazole 40mg + Domperidone 30mg', 'Gastro', 'Capsule', '40/30 mg', 'Alkem', 'H', 5, 'strip', '15 capsules', 199.0, 25],
  ['Omeprazole 20mg', 'Omez 20', 'Omeprazole', 'Gastro', 'Capsule', '20 mg', "Dr. Reddy's", 'H', 5, 'strip', '20 capsules', 61.5, 20],
  ['Metformin 500mg', 'Glycomet 500', 'Metformin', 'Antidiabetic', 'Tablet', '500 mg', 'USV', 'H', 5, 'strip', '20 tablets', 32.4, 40],
  ['Metformin SR + Glimepiride', 'Glycomet GP 1', 'Metformin 500mg + Glimepiride 1mg', 'Antidiabetic', 'Tablet', '500/1 mg', 'USV', 'H', 5, 'strip', '15 tablets', 98.0, 30],
  ['Telmisartan 40mg', 'Telma 40', 'Telmisartan', 'Cardiac', 'Tablet', '40 mg', 'Glenmark', 'H', 5, 'strip', '15 tablets', 233.0, 25],
  ['Amlodipine 5mg', 'Amlong 5', 'Amlodipine', 'Cardiac', 'Tablet', '5 mg', 'Micro Labs', 'H', 5, 'strip', '15 tablets', 46.8, 30],
  ['Atorvastatin 10mg', 'Atorva 10', 'Atorvastatin', 'Cardiac', 'Tablet', '10 mg', 'Zydus', 'H', 5, 'strip', '15 tablets', 118.0, 25],
  ['Rosuvastatin 10mg', 'Rosuvas 10', 'Rosuvastatin', 'Cardiac', 'Tablet', '10 mg', 'Sun Pharma', 'H', 5, 'strip', '15 tablets', 289.0, 15],
  ['Clopidogrel 75mg', 'Clopilet 75', 'Clopidogrel', 'Cardiac', 'Tablet', '75 mg', 'Sun Pharma', 'H', 5, 'strip', '15 tablets', 98.5, 15],
  ['Cetirizine 10mg', 'Okacet', 'Cetirizine', 'Antiallergic', 'Tablet', '10 mg', 'Cipla', 'OTC', 5, 'strip', '10 tablets', 18.9, 40],
  ['Levocetirizine + Montelukast', 'Montair LC', 'Montelukast 10mg + Levocetirizine 5mg', 'Antiallergic', 'Tablet', '10/5 mg', 'Cipla', 'H', 5, 'strip', '15 tablets', 278.0, 20],
  ['Fexofenadine 120mg', 'Allegra 120', 'Fexofenadine', 'Antiallergic', 'Tablet', '120 mg', 'Sanofi', 'H', 5, 'strip', '10 tablets', 216.0, 15],
  ['Ibuprofen + Paracetamol', 'Combiflam', 'Ibuprofen 400mg + Paracetamol 325mg', 'Analgesic', 'Tablet', '400/325 mg', 'Sanofi', 'OTC', 5, 'strip', '20 tablets', 46.5, 30],
  ['Aceclofenac + Paracetamol', 'Zerodol-P', 'Aceclofenac 100mg + Paracetamol 325mg', 'Analgesic', 'Tablet', '100/325 mg', 'Ipca', 'H', 5, 'strip', '10 tablets', 64.0, 20],
  ['Diclofenac Gel', 'Volini Gel', 'Diclofenac diethylamine', 'Topical', 'Gel', '30 g', 'Sun Pharma', 'OTC', 12, 'tube', '30 g tube', 145.0, 10],
  ['Tramadol + Paracetamol', 'Ultracet', 'Tramadol 37.5mg + Paracetamol 325mg', 'Analgesic', 'Tablet', '37.5/325 mg', 'Janssen', 'H1', 5, 'strip', '15 tablets', 218.0, 8],
  ['Cough Syrup (Dextromethorphan)', 'Benadryl DR', 'Dextromethorphan + Chlorpheniramine', 'Respiratory', 'Syrup', '100 ml', 'Kenvue', 'OTC', 5, 'bottle', '100 ml', 132.0, 12],
  ['Ambroxol + Levosalbutamol Syrup', 'Ascoril LS', 'Ambroxol + Levosalbutamol + Guaiphenesin', 'Respiratory', 'Syrup', '100 ml', 'Glenmark', 'H', 5, 'bottle', '100 ml', 118.0, 12],
  ['Salbutamol Inhaler', 'Asthalin Inhaler', 'Salbutamol', 'Respiratory', 'Inhaler', '100 mcg', 'Cipla', 'H', 5, 'unit', '200 doses', 155.0, 8],
  ['Budesonide + Formoterol Inhaler', 'Foracort 200', 'Budesonide 200mcg + Formoterol 6mcg', 'Respiratory', 'Inhaler', '200/6 mcg', 'Cipla', 'H', 5, 'unit', '120 doses', 545.0, 5],
  ['ORS Powder', 'Electral', 'Oral rehydration salts', 'Gastro', 'Powder', '21.8 g', 'FDC', 'OTC', 5, 'sachet', '21.8 g sachet', 22.0, 50],
  ['Ondansetron 4mg', 'Emeset 4', 'Ondansetron', 'Gastro', 'Tablet', '4 mg', 'Cipla', 'H', 5, 'strip', '10 tablets', 58.0, 15],
  ['Loperamide 2mg', 'Imodium', 'Loperamide', 'Gastro', 'Capsule', '2 mg', 'Kenvue', 'H', 5, 'strip', '10 capsules', 49.0, 10],
  ['Vitamin D3 60000 IU', 'Uprise D3 60K', 'Cholecalciferol', 'Vitamins', 'Capsule', '60000 IU', 'Alkem', 'OTC', 5, 'strip', '4 capsules', 132.0, 20],
  ['Calcium + Vitamin D3', 'Shelcal 500', 'Calcium carbonate + Vitamin D3', 'Vitamins', 'Tablet', '500 mg', 'Torrent', 'OTC', 5, 'strip', '15 tablets', 118.0, 25],
  ['Multivitamin', 'Becosules Z', 'B-complex + Vitamin C + Zinc', 'Vitamins', 'Capsule', '—', 'Pfizer', 'OTC', 5, 'strip', '20 capsules', 48.0, 30],
  ['Whey Protein Supplement', 'Protinex Original', 'Protein hydrolysate', 'Nutrition', 'Powder', '250 g', 'Danone', 'OTC', 18, 'jar', '250 g', 455.0, 5],
  ['Insulin Glargine', 'Basalog Refill', 'Insulin glargine', 'Antidiabetic', 'Injection', '100 IU/ml', 'Biocon', 'H', 5, 'cartridge', '3 ml cartridge', 412.0, 6, true],
  ['Levothyroxine 50mcg', 'Thyronorm 50', 'Levothyroxine', 'Hormone', 'Tablet', '50 mcg', 'Abbott', 'H', 5, 'bottle', '100 tablets', 189.0, 10],
  ['Prednisolone 10mg', 'Wysolone 10', 'Prednisolone', 'Hormone', 'Tablet', '10 mg', 'Pfizer', 'H', 5, 'strip', '10 tablets', 15.4, 10],
  ['Clotrimazole Cream', 'Candid Cream', 'Clotrimazole 1%', 'Topical', 'Cream', '20 g', 'Glenmark', 'OTC', 12, 'tube', '20 g tube', 112.0, 10],
  ['Mupirocin Ointment', 'T-Bact', 'Mupirocin 2%', 'Topical', 'Ointment', '5 g', 'GSK', 'H', 5, 'tube', '5 g tube', 178.0, 8],
  ['Antiseptic Liquid', 'Dettol Antiseptic', 'Chloroxylenol', 'First aid', 'Liquid', '250 ml', 'Reckitt', 'OTC', 18, 'bottle', '250 ml', 160.0, 10],
  ['Hand Sanitizer', 'Savlon Hand Sanitizer', 'Ethyl alcohol 70%', 'First aid', 'Liquid', '200 ml', 'ITC', 'OTC', 18, 'bottle', '200 ml', 99.0, 10],
  ['Sterile Gauze Bandage', 'Hansaplast Crepe', 'Elastic crepe bandage', 'First aid', 'Device', '10 cm', 'Beiersdorf', 'OTC', 12, 'roll', '1 roll', 210.0, 6],
  ['Eye Drops (Carboxymethylcellulose)', 'Refresh Tears', 'Carboxymethylcellulose 0.5%', 'Ophthalmic', 'Drops', '10 ml', 'Allergan', 'OTC', 5, 'bottle', '10 ml', 168.0, 8],
  ['Ciprofloxacin Eye Drops', 'Ciplox Eye Drops', 'Ciprofloxacin 0.3%', 'Ophthalmic', 'Drops', '5 ml', 'Cipla', 'H', 5, 'bottle', '5 ml', 21.5, 10],
  ['Domperidone Suspension', 'Domstal Suspension', 'Domperidone', 'Gastro', 'Syrup', '30 ml', 'Torrent', 'H', 5, 'bottle', '30 ml', 46.0, 6],
  ['Paracetamol Paediatric Drops', 'Calpol Drops', 'Paracetamol 100mg/ml', 'Analgesic', 'Drops', '15 ml', 'Haleon', 'OTC', 5, 'bottle', '15 ml', 54.0, 8],
];

const SUPPLIERS = [
  { name: 'Shree Ganesh Pharma Distributors', contact: 'Anil Kulkarni', phone: '9822014567', email: 'orders@shreeganeshpharma.example', address: 'Shop 12, Market Yard, Gultekdi, Pune 411037', gstin: '27AAKFS4821M1Z5' },
  { name: 'Medilink Healthcare LLP', contact: 'Ritu Malhotra', phone: '9850332211', email: 'sales@medilink.example', address: 'Plot 44, Bhosari MIDC, Pune 411026', gstin: '27AAQFM7713J1ZK' },
  { name: 'Sai Surgicals & Medicos', contact: 'Prakash Shinde', phone: '9763201188', email: 'saisurgicals@example.com', address: 'Laxmi Road, Shukrawar Peth, Pune 411002', gstin: '27BFRPS2290L1Z9' },
  { name: 'Apex Pharma Agencies', contact: 'Farhan Shaikh', phone: '9890456712', email: 'apex.agencies@example.com', address: '2nd floor, Kumar Plaza, Camp, Pune 411001', gstin: '27AALCA9015Q1ZC' },
  { name: 'Jeevan Rekha Distributors', contact: 'Sunita Pawar', phone: '9921188734', email: 'jeevanrekha@example.com', address: 'Near Swargate Bus Stand, Pune 411042', gstin: '27ACXPP6681D1Z2' },
  { name: 'Unicare Cold Chain Logistics', contact: 'Vikram Rao', phone: '9881109923', email: 'coldchain@unicare.example', address: 'Wakad Industrial Area, Pune 411057', gstin: '27AAECU3307R1ZP' },
];

const FIRST = ['Aarav', 'Priya', 'Rohan', 'Sneha', 'Vikram', 'Anjali', 'Rahul', 'Pooja', 'Amit', 'Neha', 'Sanjay', 'Kavita', 'Arjun', 'Meera', 'Suresh', 'Lakshmi', 'Karan', 'Divya', 'Manoj', 'Asha', 'Imran', 'Fatima', 'Joseph', 'Mary', 'Harpreet', 'Gurpreet', 'Nikhil', 'Shreya', 'Ramesh', 'Sunita', 'Aditya', 'Ishita', 'Deepak', 'Nandini'];
const LAST = ['Sharma', 'Patil', 'Deshmukh', 'Iyer', 'Kulkarni', 'Joshi', 'Mehta', 'Reddy', 'Nair', 'Khan', 'Singh', 'Gupta', 'Pawar', 'Fernandes', 'Shaikh', 'Bhosale', 'Rao', 'Jadhav', 'Agarwal', 'Chavan'];
const AREAS = ['Kothrud', 'Baner', 'Aundh', 'Shivajinagar', 'Hadapsar', 'Viman Nagar', 'Kalyani Nagar', 'Wakad', 'Karve Nagar', 'Deccan', 'Erandwane', 'Sinhagad Road'];
const DOCTORS = ['Dr. S. Gokhale', 'Dr. A. Kapoor', 'Dr. R. Menon', 'Dr. P. Deshpande', 'Dr. N. Bhatt', 'Dr. M. Qureshi'];

export const DEFAULT_SETTINGS = {
  storeName: 'Medora Pharmacy',
  tagline: 'Chemist & Druggist',
  address: 'Shop 4, Sukh Sagar Complex, Karve Road, Kothrud, Pune 411038',
  phone: '020 2546 1180',
  gstin: '27AAHFM4410K1Z3',
  dlNumbers: 'MH-PZ4-118421, MH-PZ4-118422',
  pharmacistName: 'Kiran Joshi',
  pharmacistReg: 'MSPC 74219',
  invoicePrefix: 'MED',
  nextInvoiceSeq: 1,
  expirySoonDays: 90,
  allowManualBatch: true,
  requireRxVerification: true,
  defaultDiscountPct: 0,
  receiptFooter: 'Medicines once sold are not returnable unless defective. Please check expiry before use. Get well soon!',
};

let idc = 0;
const uid = (p) => `${p}_${(++idc).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export function generateDemoData(seed = 20261218) {
  idc = 0;
  const r = rng(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const int = (a, b) => Math.floor(a + r() * (b - a + 1));
  const today = startOfDay();
  const now = Date.now();

  const suppliers = SUPPLIERS.map((s, i) => ({ id: `sup_${i + 1}`, ...s, createdAt: new Date(now - (400 + i * 30) * DAY).toISOString() }));

  const medicines = CATALOG.map((c, i) => {
    const [name, brand, generic, category, form, strength, manufacturer, schedule, gstRate, unit, pack, mrp, minStock, coldChain] = c;
    const supplier = coldChain ? suppliers[5] : suppliers[i % 5];
    const nBatches = int(1, 4);
    const batches = [];
    // A few medicines deliberately in trouble so alerts are meaningful.
    const profile = i % 11 === 3 ? 'out' : i % 7 === 2 ? 'low' : 'normal';
    for (let b = 0; b < nBatches; b++) {
      let expOffset;
      const roll = r();
      if (b === 0 && i % 9 === 4) expOffset = -int(5, 70); // expired
      else if (b === 0 && roll < 0.28) expOffset = int(6, 88); // expiring soon
      else expOffset = int(130, 900);
      const expDate = new Date(today.getTime() + expOffset * DAY);
      expDate.setDate(28);
      const mfgDate = new Date(expDate.getTime() - int(540, 730) * DAY);
      mfgDate.setDate(1);
      let qty = int(20, 140);
      if (profile === 'low') qty = int(1, Math.max(2, Math.floor(minStock / nBatches) - 2));
      if (profile === 'out') qty = expOffset < 0 ? int(3, 10) : 0;
      const priceDrift = 1 - b * 0.02;
      const bMrp = round2(mrp * (priceDrift < 0.94 ? 0.94 : priceDrift) + (b > 0 ? 0 : 0));
      const sellingPrice = r() < 0.25 ? round2(bMrp * 0.95) : bMrp;
      const purchasePrice = round2(bMrp * (0.68 + r() * 0.1));
      const receivedAt = new Date(Math.min(now - DAY, mfgDate.getTime() + int(20, 90) * DAY));
      const prefix = brand.replace(/[^A-Z]/gi, '').slice(0, 2).toUpperCase();
      batches.push({
        id: uid('bat'),
        batchNo: `${prefix}${int(1, 9)}${String(int(100, 999))}${String.fromCharCode(65 + b)}`,
        mfgDate: mfgDate.toISOString(),
        expDate: expDate.toISOString(),
        qty,
        purchasePrice,
        sellingPrice,
        mrp: bMrp,
        supplierId: supplier.id,
        receivedAt: receivedAt.toISOString(),
      });
    }
    return {
      id: `med_${i + 1}`,
      name, brand, generic, category, form, strength, manufacturer, schedule,
      gstRate, unit, pack, minStock,
      hsn: form === 'Device' ? '3005' : form === 'Powder' && category === 'Nutrition' ? '2106' : form === 'Liquid' ? '3808' : '3004',
      barcode: `890${String(1000000000 + i * 7919 + 13).slice(0, 10)}`,
      supplierId: supplier.id,
      coldChain: !!coldChain,
      createdAt: new Date(now - int(200, 600) * DAY).toISOString(),
      batches,
    };
  });

  const patients = [];
  const used = new Set();
  for (let i = 0; i < 34; i++) {
    let name;
    do name = `${FIRST[i % FIRST.length]} ${pick(LAST)}`; while (used.has(name));
    used.add(name);
    patients.push({
      id: `pat_${i + 1}`,
      name,
      mobile: `${pick(['98', '97', '99', '88', '90', '70'])}${String(int(10000000, 99999999))}`,
      address: `${int(1, 220)}, ${pick(['Shanti', 'Gokul', 'Sai', 'Om', 'Krishna', 'Ganga'])} ${pick(['Apartments', 'Society', 'Residency', 'Heights'])}, ${pick(AREAS)}, Pune`,
      age: int(4, 82),
      gender: i % 2 ? 'Female' : 'Male',
      allergies: i % 9 === 0 ? 'Penicillin' : '',
      createdAt: new Date(now - int(70, 500) * DAY).toISOString(),
    });
  }

  // Sales history: ~60 days. Busier on weekdays and in the evening.
  const bills = [];
  const movements = [];
  let seq = 1;
  const settings = { ...DEFAULT_SETTINGS };
  const sellable = (m, at) => m.batches.filter((b) => new Date(b.expDate) > at);
  const popularity = medicines.map((m, i) => (i < 2 ? 5 : ['Analgesic', 'Gastro', 'Antiallergic'].includes(m.category) ? 3 : m.category === 'Cardiac' || m.category === 'Antidiabetic' ? 2.2 : 1));
  const totalPop = popularity.reduce((a, b) => a + b, 0);
  const pickMed = () => {
    let x = r() * totalPop;
    for (let i = 0; i < medicines.length; i++) {
      x -= popularity[i];
      if (x <= 0) return medicines[i];
    }
    return medicines[0];
  };

  for (let d = 59; d >= 0; d--) {
    const day = new Date(today.getTime() - d * DAY);
    const dow = day.getDay();
    let n = dow === 0 ? int(3, 6) : int(6, 12);
    if (d === 0) {
      const hour = new Date().getHours();
      n = Math.max(2, Math.min(n, Math.floor((hour - 8) * 0.9)));
    }
    const times = Array.from({ length: n }, () => {
      const h = r() < 0.55 ? int(17, 21) : int(9, 13);
      return new Date(day.getTime() + h * 3600000 + int(0, 59) * 60000);
    }).filter((t) => t.getTime() < now - 5 * 60000).sort((a, b) => a - b);

    for (const at of times) {
      const walkIn = r() < 0.22;
      const patient = walkIn ? null : pick(patients);
      const nItems = int(1, 4);
      const lines = [];
      const seen = new Set();
      for (let k = 0; k < nItems; k++) {
        const m = pickMed();
        if (seen.has(m.id)) continue;
        if (walkIn && m.schedule !== 'OTC') continue;
        const bs = sellable(m, at);
        if (!bs.length) continue;
        seen.add(m.id);
        const b = bs.sort((x, y) => new Date(x.expDate) - new Date(y.expDate))[0];
        lines.push({
          medicineId: m.id, name: m.name, brand: m.brand, strength: m.strength, form: m.form, schedule: m.schedule,
          batchId: b.id, batchNo: b.batchNo, expDate: b.expDate,
          qty: m.unit === 'strip' ? int(1, 3) : 1,
          unitPrice: b.sellingPrice, mrp: b.mrp,
          discountPct: r() < 0.15 ? pick([5, 10]) : 0,
          gstRate: m.gstRate, hsn: m.hsn,
        });
      }
      if (!lines.length) continue;
      const totals = billTotals(lines, 0);
      const needsRx = lines.some((l) => l.schedule !== 'OTC');
      const method = pick(['upi', 'upi', 'upi', 'cash', 'cash', 'debit', 'credit', 'upi']);
      const id = uid('bill');
      bills.push({
        id,
        invoiceNo: formatInvoiceNo(settings.invoicePrefix, seq++, at),
        patientId: patient?.id || null,
        patientName: patient?.name || 'Walk-in customer',
        patientMobile: patient?.mobile || '',
        items: lines,
        extraDiscountPct: 0,
        totals,
        payment: { method, reference: method === 'upi' ? `UPI${int(100000, 999999)}${int(1000, 9999)}` : '', tendered: method === 'cash' ? Math.ceil(totals.total / 100) * 100 : totals.total },
        rx: needsRx ? { verified: true, doctor: pick(DOCTORS), rxDate: at.toISOString(), notes: '' } : null,
        createdAt: at.toISOString(),
        cashier: settings.pharmacistName,
        status: 'paid',
      });
      for (const l of lines) {
        movements.push({ id: uid('mov'), medicineId: l.medicineId, batchId: l.batchId, type: 'sale', qty: -l.qty, ref: id, at: at.toISOString() });
      }
    }
  }
  settings.nextInvoiceSeq = seq;

  const purchases = [];
  for (const m of medicines) {
    for (const b of m.batches) {
      const id = uid('pur');
      const received = b.qty + movements.filter((x) => x.batchId === b.id).reduce((s, x) => s - x.qty, 0);
      purchases.push({
        id,
        supplierId: b.supplierId,
        supplierInvoice: `INV-${int(10000, 99999)}`,
        date: b.receivedAt,
        items: [{ medicineId: m.id, batchId: b.id, batchNo: b.batchNo, qty: received, purchasePrice: b.purchasePrice }],
        total: round2(received * b.purchasePrice),
      });
      movements.push({ id: uid('mov'), medicineId: m.id, batchId: b.id, type: 'purchase', qty: received, ref: id, at: b.receivedAt });
    }
  }
  movements.sort((a, b) => new Date(b.at) - new Date(a.at));
  bills.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  purchases.sort((a, b) => new Date(b.date) - new Date(a.date));

  return { version: 1, generatedAt: new Date().toISOString(), settings, medicines, patients, suppliers, bills, purchases, movements };
}

export { uid };
