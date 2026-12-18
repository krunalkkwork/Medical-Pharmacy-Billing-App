export const CATEGORIES = ['Analgesic', 'Antibiotic', 'Antiallergic', 'Antidiabetic', 'Cardiac', 'Gastro', 'Respiratory', 'Vitamins', 'Nutrition', 'Hormone', 'Topical', 'Ophthalmic', 'First aid', 'Other'];
export const FORMS = ['Tablet', 'Capsule', 'Syrup', 'Suspension', 'Drops', 'Injection', 'Inhaler', 'Cream', 'Ointment', 'Gel', 'Powder', 'Liquid', 'Device'];
export const UNITS = ['strip', 'bottle', 'tube', 'unit', 'vial', 'cartridge', 'sachet', 'jar', 'roll', 'box'];
export const SCHEDULES = [
  { value: 'OTC', label: 'OTC · no prescription' },
  { value: 'H', label: 'Schedule H · prescription' },
  { value: 'H1', label: 'Schedule H1 · prescription + register' },
  { value: 'X', label: 'Schedule X · prescription retained' },
];
// GST is set per medicine. These are the slabs offered in the form; confirm
// current rates for each HSN code with your accountant.
export const GST_SLABS = [0, 5, 12, 18];
