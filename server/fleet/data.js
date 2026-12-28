// Static, fictional reference data for the fleet module. Everything here is
// SIMULATED: drivers, plates, transporters and dealers do not exist.

const DESTINATIONS = [
  { id: 'HYD', name: 'Hyderabad', state: 'TG', stateName: 'Telangana', lat: 17.385, lng: 78.487 },
  { id: 'WGL', name: 'Warangal', state: 'TG', stateName: 'Telangana', lat: 17.969, lng: 79.594 },
  { id: 'VJA', name: 'Vijayawada', state: 'AP', stateName: 'Andhra Pradesh', lat: 16.506, lng: 80.648 },
  { id: 'VSP', name: 'Visakhapatnam', state: 'AP', stateName: 'Andhra Pradesh', lat: 17.687, lng: 83.219 },
  { id: 'KNL', name: 'Kurnool', state: 'AP', stateName: 'Andhra Pradesh', lat: 15.829, lng: 78.037 },
  { id: 'BLR', name: 'Bengaluru', state: 'KA', stateName: 'Karnataka', lat: 12.972, lng: 77.594 },
  { id: 'HBL', name: 'Hubballi', state: 'KA', stateName: 'Karnataka', lat: 15.364, lng: 75.124 },
  { id: 'NGP', name: 'Nagpur', state: 'MH', stateName: 'Maharashtra', lat: 21.146, lng: 79.088 },
  { id: 'PNQ', name: 'Pune', state: 'MH', stateName: 'Maharashtra', lat: 18.52, lng: 73.856 },
  { id: 'BBI', name: 'Bhubaneswar', state: 'OD', stateName: 'Odisha', lat: 20.296, lng: 85.825 },
  { id: 'IDR', name: 'Indore', state: 'MP', stateName: 'Madhya Pradesh', lat: 22.72, lng: 75.857 },
  { id: 'BPL', name: 'Bhopal', state: 'MP', stateName: 'Madhya Pradesh', lat: 23.259, lng: 77.412 },
];
const destById = Object.fromEntries(DESTINATIONS.map((d) => [d.id, d]));

// Inbound material sources for the tippers, by receiving plant (positions approximate).
const SOURCES = {
  MTP: [
    { id: 'S-RGM', name: 'Ramagundam', material: 'Fly ash', lat: 18.76, lng: 79.47 },
    { id: 'S-KGM', name: 'Kothagudem', material: 'Coal', lat: 17.55, lng: 80.62 },
  ],
  DCP: [
    { id: 'S-VJW', name: 'Vijayawada (power station)', material: 'Fly ash', lat: 16.62, lng: 80.55 },
    { id: 'S-VSG', name: 'Visakhapatnam port', material: 'Gypsum', lat: 17.7, lng: 83.28 },
  ],
  GDP: [{ id: 'S-RCR', name: 'Raichur', material: 'Fly ash', lat: 16.21, lng: 77.36 }],
  JRB: [{ id: 'S-KGN', name: 'Khargone', material: 'Fly ash', lat: 21.82, lng: 75.61 }],
  BYV: [{ id: 'S-SMH', name: 'Simhadri', material: 'Fly ash', lat: 17.59, lng: 83.02 }],
  JJP: [{ id: 'S-ANG', name: 'Angul', material: 'Slag', lat: 20.84, lng: 85.1 }],
};

// Vehicles per plant: bulk tankers, bagged-cement flatbeds, inbound tippers (40 in total).
const FLEET_PLAN = {
  MTP: { bulk: 4, bag: 3, tipper: 2 },
  DCP: { bulk: 4, bag: 3, tipper: 2 },
  GDP: { bulk: 2, bag: 2, tipper: 1 },
  JRB: { bulk: 2, bag: 2, tipper: 1 },
  BYV: { bulk: 2, bag: 3, tipper: 1 },
  JJP: { bulk: 2, bag: 3, tipper: 1 },
};

const TYPES = {
  bulk: { label: 'Bulk cement tanker', short: 'Bulk tanker', code: 'B', pack: 'Bulk', payload: [28, 30, 32], rate: [45, 70] },
  bag: { label: 'Bagged-cement flatbed', short: 'Flatbed', code: 'F', pack: 'Bag', payload: [24, 25, 27], rate: [28, 42] },
  tipper: { label: 'Tipper (inbound materials)', short: 'Tipper', code: 'T', pack: 'Inbound', payload: [20, 22, 25], rate: [60, 80] },
};

// The lifecycle, in order. Tippers run the same machine at the supplier's yard, then deliver to the plant.
const STAGES = [
  { key: 'ordered', label: 'Ordered' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'gate_in', label: 'Gate-in' },
  { key: 'tare', label: 'Tare weigh' },
  { key: 'loading', label: 'Loading' },
  { key: 'gross', label: 'Gross weigh' },
  { key: 'invoice', label: 'Invoice & e-way bill' },
  { key: 'gate_out', label: 'Gate-out' },
  { key: 'in_transit', label: 'In transit' },
  { key: 'delivered', label: 'Delivered (e-POD)' },
  { key: 'return', label: 'Return' },
];
const STAGE_IDX = Object.fromEntries(STAGES.map((s, i) => [s.key, i]));

// Grade mix of a plant's cement (the same shares the KPI registry uses for its Grade dimension).
const GRADE_SHARE = { 'OPC 53': 0.4, 'OPC 43': 0.13, PPC: 0.32, PSC: 0.09, CC: 0.06 };

const FIRST = ['Anand', 'Bhaskar', 'Chandra', 'Devendra', 'Eshwar', 'Gopal', 'Harish', 'Imran', 'Jagan', 'Kishore', 'Lokesh', 'Mahesh', 'Naveen', 'Omkar', 'Prakash', 'Raghu', 'Sanjay', 'Tarun', 'Umesh', 'Venkat', 'Yashwant', 'Zahid', 'Dilip', 'Farooq', 'Hemant', 'Ismail', 'Jayant', 'Kamal', 'Laxman', 'Manoj', 'Narayan', 'Pavan', 'Rakesh', 'Srinu', 'Tukaram', 'Uday', 'Vikram', 'Wasim', 'Yogesh', 'Ajay'];
const LAST = ['Naidu', 'Reddy', 'Rao', 'Patil', 'Khan', 'Sahoo', 'Behera', 'Verma', 'Chouhan', 'Das', 'Goud', 'Yadav', 'Shinde', 'Pillai', 'Mishra', 'Nayak', 'Jadhav', 'Rathod', 'Sheikh', 'Kulkarni'];
const TRANSPORTERS = ['Godavari Haulage', 'Krishna Carriers', 'Vindhya Logistics', 'Kalinga Roadlines', 'Deccan Freight'];
const STATE_REG = { TG: 'TS', AP: 'AP', MP: 'MP', OD: 'OD' };

module.exports = { DESTINATIONS, destById, SOURCES, FLEET_PLAN, TYPES, STAGES, STAGE_IDX, GRADE_SHARE, FIRST, LAST, TRANSPORTERS, STATE_REG };
