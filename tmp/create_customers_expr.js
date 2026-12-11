
(async () => {
  const CUSTOMERS = [{"name": "Walk-in Customer", "phone": "03001110001", "customerType": "Individual", "city": "Karachi", "notes": "Default POS walk-in"}, {"name": "Ahmed Khan", "phone": "03001110002", "customerType": "Individual", "city": "Karachi", "address": "North Nazimabad", "notes": "Regular dine-in"}, {"name": "Bilal Hussain", "phone": "03001110003", "customerType": "Individual", "city": "Karachi", "address": "Gulshan-e-Iqbal"}, {"name": "Usman Ali", "phone": "03001110004", "customerType": "Individual", "city": "Karachi", "address": "Clifton"}, {"name": "Hamza Sheikh", "phone": "03001110005", "customerType": "Individual", "city": "Karachi", "address": "DHA Phase 6"}, {"name": "Saad Malik", "phone": "03001110006", "customerType": "Individual", "city": "Karachi", "address": "PECHS"}, {"name": "Farhan Raza", "phone": "03001110007", "customerType": "Individual", "city": "Karachi", "address": "Bahadurabad"}, {"name": "Zainab Fatima", "phone": "03001110008", "customerType": "Individual", "city": "Karachi", "address": "Gulistan-e-Jauhar"}, {"name": "Ayesha Siddiqui", "phone": "03001110009", "customerType": "Individual", "city": "Karachi", "address": "Shahrah-e-Faisal"}, {"name": "Corporate Office Orders", "phone": "03001110010", "customerType": "Business", "city": "Karachi", "company": "Corporate Desk", "address": "I.I. Chundrigar Road", "creditLimit": 50000, "creditTerms": "Net 15"}, {"name": "Hotel Parkside", "phone": "03001110011", "customerType": "Business", "city": "Karachi", "company": "Hotel Parkside", "address": "Shahrah-e-Faisal", "creditLimit": 100000, "creditTerms": "Net 30"}, {"name": "Event Catering Client", "phone": "03001110012", "customerType": "Business", "city": "Karachi", "company": "Events Co", "address": "Korangi", "creditLimit": 75000, "creditTerms": "Net 7"}, {"name": "Ali Traders", "phone": "03001110013", "customerType": "Business", "city": "Karachi", "company": "Ali Traders", "address": "Saddar"}, {"name": "Sana Mirza", "phone": "03001110014", "customerType": "Individual", "city": "Karachi", "address": "Malir"}, {"name": "Omar Farooq", "phone": "03001110015", "customerType": "Individual", "city": "Karachi", "address": "Federal B Area"}];
  const token = localStorage.getItem('auth_token') || '';
  const companyId = localStorage.getItem('company_id')
    || localStorage.getItem('activeCompanyId')
    || localStorage.getItem('selectedCompanyId')
    || '';
  if (!token) return JSON.stringify({ ok: false, error: 'Not authenticated' });
  const headers = {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer ' + token,
    'X-Company-Id': companyId,
  };

  const result = { ok: true, created: 0, existing: 0, failed: 0, errors: [], names: [] };

  // existing customers
  const existingNames = new Set();
  const existingPhones = new Set();
  let page = 1;
  while (page <= 20) {
    const res = await fetch('/api/warehouse/customers?limit=100&page=' + page, {
      headers, credentials: 'include'
    });
    const data = await res.json();
    const rows = data?.data || data?.customers || [];
    const arr = Array.isArray(rows) ? rows : (rows.items || []);
    if (!arr.length) break;
    for (const c of arr) {
      existingNames.add(String(c.name || '').trim().toLowerCase());
      if (c.phone) existingPhones.add(String(c.phone).trim());
    }
    const total = data?.pagination?.total || arr.length;
    if (page * 100 >= total) break;
    page += 1;
  }

  for (const c of CUSTOMERS) {
    const key = c.name.trim().toLowerCase();
    if (existingNames.has(key) || (c.phone && existingPhones.has(c.phone))) {
      result.existing += 1;
      continue;
    }
    const body = {
      name: c.name,
      phone: c.phone,
      customerType: c.customerType || 'Individual',
      company: c.company || null,
      status: 'Active',
      creditLimit: c.creditLimit || 0,
      creditTerms: c.creditTerms || 'Net 30',
      notes: c.notes || 'Created for Bisons company account',
      address: {
        street: c.address || '',
        city: c.city || 'Karachi',
        country: 'Pakistan',
      },
    };
    const res = await fetch('/api/warehouse/customers', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(body),
    });
    let data = null;
    try { data = await res.json(); } catch (_) {}
    if (res.status >= 200 && res.status < 300) {
      result.created += 1;
      result.names.push(c.name);
      existingNames.add(key);
      if (c.phone) existingPhones.add(c.phone);
    } else {
      result.failed += 1;
      if (result.errors.length < 20) {
        result.errors.push((data?.message || ('HTTP ' + res.status)) + ' :: ' + c.name);
      }
    }
  }

  return JSON.stringify(result);
})()
