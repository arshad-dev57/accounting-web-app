
(async () => {
  const UPDATES = [{"name": "Mutton", "category": "Koyla Karahi", "costPrice": 3200, "sellingPrice": 3200}, {"name": "Mughaz", "category": "Koyla Karahi", "costPrice": 2800, "sellingPrice": 2800}, {"name": "Whole Chicken", "category": "Koyla Karahi", "costPrice": 900, "sellingPrice": 900}, {"name": "Bonless Chicken", "category": "Koyla Karahi", "costPrice": 1200, "sellingPrice": 1200}, {"name": "Prawn", "category": "Koyla Karahi", "costPrice": 2500, "sellingPrice": 2500}, {"name": "Chicken Tikka Leg", "category": "BBQ", "costPrice": 1400, "sellingPrice": 1400}, {"name": "Chicken Drum Stick", "category": "BBQ", "costPrice": 1100, "sellingPrice": 1100}, {"name": "Bonless Chicken", "category": "BBQ", "costPrice": 1200, "sellingPrice": 1200}, {"name": "Beaf Meat", "category": "BBQ", "costPrice": 2000, "sellingPrice": 2000}, {"name": "Beaf Fat", "category": "BBQ", "costPrice": 800, "sellingPrice": 800}, {"name": "Chicken Tikka Chest", "category": "BBQ", "costPrice": 1500, "sellingPrice": 1500}, {"name": "Pepsi Regular Tin", "category": "Cold Drink", "costPrice": 100, "sellingPrice": 100}, {"name": "Pepsi Zero Regular Tin", "category": "Cold Drink", "costPrice": 100, "sellingPrice": 100}, {"name": "7up Regular Tin", "category": "Cold Drink", "costPrice": 100, "sellingPrice": 100}, {"name": "7up Zero Regular Tin", "category": "Cold Drink", "costPrice": 100, "sellingPrice": 100}, {"name": "Dew Regular Tin", "category": "Cold Drink", "costPrice": 100, "sellingPrice": 100}, {"name": "Mirinda Regular Tin", "category": "Cold Drink", "costPrice": 100, "sellingPrice": 100}, {"name": "Pakola Water Small", "category": "Cold Drink", "costPrice": 50, "sellingPrice": 50}, {"name": "Pakola Water Large", "category": "Cold Drink", "costPrice": 80, "sellingPrice": 80}, {"name": "Pakola Regular Tin", "category": "Cold Drink", "costPrice": 100, "sellingPrice": 100}, {"name": "Apple Sidra Regular Tin", "category": "Cold Drink", "costPrice": 120, "sellingPrice": 120}, {"name": "1.5 Coldrink", "category": "Cold Drink", "costPrice": 180, "sellingPrice": 180}, {"name": "Good Milk", "category": "Dairy", "costPrice": 280, "sellingPrice": 280}, {"name": "Full Dairy Cream", "category": "Dairy", "costPrice": 450, "sellingPrice": 450}, {"name": "Yogurt (Dahi)", "category": "Dairy", "costPrice": 200, "sellingPrice": 200}, {"name": "Powder Milk", "category": "Dairy", "costPrice": 900, "sellingPrice": 900}, {"name": "Nur Pur Cream", "category": "Dairy", "costPrice": 220, "sellingPrice": 220}, {"name": "Unsalted Butter", "category": "Dairy", "costPrice": 1200, "sellingPrice": 1200}, {"name": "Nur Pur Milk", "category": "Dairy", "costPrice": 260, "sellingPrice": 260}, {"name": "Chedder Cheese", "category": "Dairy", "costPrice": 1800, "sellingPrice": 1800}, {"name": "Mozzarella Cheese", "category": "Dairy", "costPrice": 1600, "sellingPrice": 1600}, {"name": "Tohfa Cooking Oil", "category": "Cooking Oil", "costPrice": 700, "sellingPrice": 700}, {"name": "Millan Palm Oil", "category": "Cooking Oil", "costPrice": 550, "sellingPrice": 550}, {"name": "Tohfa Ghee", "category": "Cooking Oil", "costPrice": 900, "sellingPrice": 900}, {"name": "Cutter Mirch (karahi)", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Garam Masala (karahi)", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Garam Masala (BBQ)", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Black Pepper (karahi)", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "White Pepper", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Chat Masala", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Mustard Powder", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Dhanya Powder", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Zeera Powder", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Coconut Powder", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Chicken Powder", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Laal Mirch Powder", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Black & White Pepper", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Imli Packet", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Acid (Sirka)", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Zeera Cutter", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Brown Onion", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Yeast", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Fish Masala", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Lal Mirch Sabut", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Green color", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Lal Color", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Zaeda Rang", "category": "Spices", "costPrice": 250, "sellingPrice": 250}, {"name": "Ketchup 10 gm", "category": "Sauce", "costPrice": 40, "sellingPrice": 40}, {"name": "Mayonnaise 2ltr", "category": "Sauce", "costPrice": 850, "sellingPrice": 850}, {"name": "Ketchup", "category": "Sauce", "costPrice": 350, "sellingPrice": 350}, {"name": "Chilli Gaelic", "category": "Sauce", "costPrice": 400, "sellingPrice": 400}, {"name": "National Mayo", "category": "Sauce", "costPrice": 500, "sellingPrice": 500}, {"name": "Tomato", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Cucumber", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Hari Mirch", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Onion", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Dhanya", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Adrak", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Lassan Chila howa", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Lemon", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Gobi", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Carrot", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Papaya", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Shimla Mirch", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Lassan Sabut", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Malir Mirch", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Chukandar", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Podina", "category": "Vegetable", "costPrice": 120, "sellingPrice": 120}, {"name": "Fine Ata", "category": "Tandoor", "costPrice": 160, "sellingPrice": 160}, {"name": "Chakki Ata", "category": "Tandoor", "costPrice": 170, "sellingPrice": 170}, {"name": "Meda", "category": "Tandoor", "costPrice": 150, "sellingPrice": 150}, {"name": "Namak", "category": "Tandoor", "costPrice": 180, "sellingPrice": 180}, {"name": "Soda", "category": "Tandoor", "costPrice": 180, "sellingPrice": 180}, {"name": "White Till", "category": "Tandoor", "costPrice": 180, "sellingPrice": 180}, {"name": "Sugar", "category": "Tandoor", "costPrice": 180, "sellingPrice": 180}, {"name": "Chicken", "category": "Appetizer", "costPrice": 900, "sellingPrice": 900}, {"name": "Wings", "category": "Appetizer", "costPrice": 800, "sellingPrice": 800}, {"name": "Fries", "category": "Appetizer", "costPrice": 400, "sellingPrice": 400}, {"name": "Bread Crums", "category": "Appetizer", "costPrice": 450, "sellingPrice": 450}, {"name": "Nuggets", "category": "Appetizer", "costPrice": 900, "sellingPrice": 900}, {"name": "Fish Fillet", "category": "Appetizer", "costPrice": 1400, "sellingPrice": 1400}, {"name": "Garlic Powder", "category": "Appetizer", "costPrice": 450, "sellingPrice": 450}, {"name": "Adrak Powder", "category": "Appetizer", "costPrice": 450, "sellingPrice": 450}, {"name": "Baking Powder", "category": "Appetizer", "costPrice": 450, "sellingPrice": 450}, {"name": "Mustard Paste", "category": "Appetizer", "costPrice": 450, "sellingPrice": 450}, {"name": "Black Paper", "category": "Appetizer", "costPrice": 450, "sellingPrice": 450}, {"name": "White Pepper", "category": "Appetizer", "costPrice": 450, "sellingPrice": 450}, {"name": "Tatri", "category": "Appetizer", "costPrice": 450, "sellingPrice": 450}, {"name": "Salt / Namak", "category": "Appetizer", "costPrice": 450, "sellingPrice": 450}, {"name": "Chicken Powder", "category": "Appetizer", "costPrice": 450, "sellingPrice": 450}, {"name": "Lal Mirch Powder", "category": "Appetizer", "costPrice": 450, "sellingPrice": 450}, {"name": "Koyla", "category": "Other Items", "costPrice": 200, "sellingPrice": 200}];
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

  // Load all products (paginate)
  const byName = {};
  let page = 1;
  while (page <= 20) {
    const res = await fetch('/api/warehouse/products?limit=100&page=' + page, {
      headers, credentials: 'include'
    });
    const data = await res.json();
    const rows = data?.data || [];
    const arr = Array.isArray(rows) ? rows : [];
    if (!arr.length) break;
    for (const p of arr) {
      const key = String(p.name || '').trim().toLowerCase();
      if (!byName[key]) byName[key] = [];
      byName[key].push(p);
    }
    const total = data?.pagination?.total || data?.count || arr.length;
    if (page * 100 >= total) break;
    page += 1;
  }

  const result = { ok: true, updated: 0, missing: 0, failed: 0, errors: [], sample: [] };
  const usedIds = new Set();

  for (const u of UPDATES) {
    const key = u.name.trim().toLowerCase();
    const candidates = (byName[key] || []).filter(p => !usedIds.has(p.id));
    const prod = candidates[0];
    if (!prod) {
      result.missing += 1;
      if (result.errors.length < 20) result.errors.push('missing: ' + u.name);
      continue;
    }
    usedIds.add(prod.id);

    // Prefer JSON PUT; fall back to FormData if needed
    const body = {
      name: prod.name,
      categoryId: prod.categoryId,
      costPrice: u.costPrice,
      sellingPrice: u.sellingPrice,
      currentStock: 0,
      stockUnitName: prod.stockUnitName || 'Pcs',
      salesUnitName: prod.salesUnitName || 'Pcs',
      purchaseUnitName: prod.purchaseUnitName || 'Pcs',
      trackInventory: prod.trackInventory !== false,
      showInPos: prod.showInPos !== false,
      itemType: prod.itemType || 'READY_ITEM',
      productType: prod.productType || 'Physical',
      currencyCode: prod.currencyCode || 'PKR',
      taxType: prod.taxType || 'Exclusive',
      rackLocationName: prod.rackLocationName || 'A-1-B1',
      countryOfOriginName: prod.countryOfOriginName || 'Pakistan',
    };

    const res = await fetch('/api/warehouse/products/' + prod.id, {
      method: 'PUT',
      headers,
      credentials: 'include',
      body: JSON.stringify(body),
    });
    let data = null;
    try { data = await res.json(); } catch (_) {}
    if (res.status >= 200 && res.status < 300) {
      result.updated += 1;
      if (result.sample.length < 5) {
        result.sample.push({ name: u.name, cost: u.costPrice, sell: u.sellingPrice });
      }
    } else {
      result.failed += 1;
      if (result.errors.length < 25) {
        result.errors.push((data && data.message ? data.message : ('HTTP ' + res.status)) + ' :: ' + u.name);
      }
    }
  }

  return JSON.stringify(result);
})()
