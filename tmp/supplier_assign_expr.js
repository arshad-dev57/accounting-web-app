
(async () => {
  const VENDORS = ["Amir Chicken", "Lahori Chicken", "Shabbar Mutton", "Sheraz Mutton", "Ameer Sahab Mutton", "Salman Dispossible", "Razaq Koyla", "Al Murtaza trader pakola wa", "Furqan Dahi", "SS Masal", "Taha Yougurt", "BS Chemical", "N.N Enterprisess", "Asad Enterprises", "Malik Brothers", "Pakistan Bav Limited", "Springs Edibles PVT Limited", "Azhar Meat", "Jamal Gas", "Hassan Zai Vagetables", "Premier Aata", "Fry Me Fries", "I.H Packages", "Tawakkal Marketing (NUR PUR)"];
  const ASSIGNMENTS = [{"product": "Mutton", "category": "Koyla Karahi", "supplier": "Shabbar Mutton"}, {"product": "Mughaz", "category": "Koyla Karahi", "supplier": "Ameer Sahab Mutton"}, {"product": "Whole Chicken", "category": "Koyla Karahi", "supplier": "Lahori Chicken"}, {"product": "Bonless Chicken", "category": "Koyla Karahi", "supplier": "Amir Chicken"}, {"product": "Prawn", "category": "Koyla Karahi", "supplier": "Azhar Meat"}, {"product": "Chicken Tikka Leg", "category": "BBQ", "supplier": "Amir Chicken"}, {"product": "Chicken Drum Stick", "category": "BBQ", "supplier": "Lahori Chicken"}, {"product": "Bonless Chicken", "category": "BBQ", "supplier": "Amir Chicken"}, {"product": "Beaf Meat", "category": "BBQ", "supplier": "Azhar Meat"}, {"product": "Beaf Fat", "category": "BBQ", "supplier": "Azhar Meat"}, {"product": "Chicken Tikka Chest", "category": "BBQ", "supplier": "Amir Chicken"}, {"product": "Pepsi Regular Tin", "category": "Cold Drink", "supplier": "Pakistan Bav Limited"}, {"product": "Pepsi Zero Regular Tin", "category": "Cold Drink", "supplier": "Pakistan Bav Limited"}, {"product": "7up Regular Tin", "category": "Cold Drink", "supplier": "Springs Edibles PVT Limited"}, {"product": "7up Zero Regular Tin", "category": "Cold Drink", "supplier": "Springs Edibles PVT Limited"}, {"product": "Dew Regular Tin", "category": "Cold Drink", "supplier": "Pakistan Bav Limited"}, {"product": "Mirinda Regular Tin", "category": "Cold Drink", "supplier": "Pakistan Bav Limited"}, {"product": "Pakola Water Small", "category": "Cold Drink", "supplier": "Al Murtaza trader pakola wa"}, {"product": "Pakola Water Large", "category": "Cold Drink", "supplier": "Al Murtaza trader pakola wa"}, {"product": "Pakola Regular Tin", "category": "Cold Drink", "supplier": "Al Murtaza trader pakola wa"}, {"product": "Apple Sidra Regular Tin", "category": "Cold Drink", "supplier": "Springs Edibles PVT Limited"}, {"product": "1.5 Coldrink", "category": "Cold Drink", "supplier": "Pakistan Bav Limited"}, {"product": "Good Milk", "category": "Dairy", "supplier": "Tawakkal Marketing (NUR PUR)"}, {"product": "Full Dairy Cream", "category": "Dairy", "supplier": "Tawakkal Marketing (NUR PUR)"}, {"product": "Yogurt (Dahi)", "category": "Dairy", "supplier": "Furqan Dahi"}, {"product": "Powder Milk", "category": "Dairy", "supplier": "Tawakkal Marketing (NUR PUR)"}, {"product": "Nur Pur Cream", "category": "Dairy", "supplier": "Tawakkal Marketing (NUR PUR)"}, {"product": "Unsalted Butter", "category": "Dairy", "supplier": "Taha Yougurt"}, {"product": "Nur Pur Milk", "category": "Dairy", "supplier": "Tawakkal Marketing (NUR PUR)"}, {"product": "Chedder Cheese", "category": "Dairy", "supplier": "Taha Yougurt"}, {"product": "Mozzarella Cheese", "category": "Dairy", "supplier": "Taha Yougurt"}, {"product": "Tohfa Cooking Oil", "category": "Cooking Oil", "supplier": "Asad Enterprises"}, {"product": "Millan Palm Oil", "category": "Cooking Oil", "supplier": "Asad Enterprises"}, {"product": "Tohfa Ghee", "category": "Cooking Oil", "supplier": "Asad Enterprises"}, {"product": "Cutter Mirch (karahi)", "category": "Spices", "supplier": "SS Masal"}, {"product": "Garam Masala (karahi)", "category": "Spices", "supplier": "SS Masal"}, {"product": "Garam Masala (BBQ)", "category": "Spices", "supplier": "SS Masal"}, {"product": "Black Pepper (karahi)", "category": "Spices", "supplier": "SS Masal"}, {"product": "White Pepper", "category": "Spices", "supplier": "SS Masal"}, {"product": "Chat Masala", "category": "Spices", "supplier": "SS Masal"}, {"product": "Mustard Powder", "category": "Spices", "supplier": "SS Masal"}, {"product": "Dhanya Powder", "category": "Spices", "supplier": "SS Masal"}, {"product": "Zeera Powder", "category": "Spices", "supplier": "SS Masal"}, {"product": "Coconut Powder", "category": "Spices", "supplier": "SS Masal"}, {"product": "Chicken Powder", "category": "Spices", "supplier": "SS Masal"}, {"product": "Laal Mirch Powder", "category": "Spices", "supplier": "SS Masal"}, {"product": "Black & White Pepper", "category": "Spices", "supplier": "SS Masal"}, {"product": "Imli Packet", "category": "Spices", "supplier": "BS Chemical"}, {"product": "Acid (Sirka)", "category": "Spices", "supplier": "BS Chemical"}, {"product": "Zeera Cutter", "category": "Spices", "supplier": "SS Masal"}, {"product": "Brown Onion", "category": "Spices", "supplier": "Hassan Zai Vagetables"}, {"product": "Yeast", "category": "Spices", "supplier": "BS Chemical"}, {"product": "Fish Masala", "category": "Spices", "supplier": "SS Masal"}, {"product": "Lal Mirch Sabut", "category": "Spices", "supplier": "SS Masal"}, {"product": "Green color", "category": "Spices", "supplier": "BS Chemical"}, {"product": "Lal Color", "category": "Spices", "supplier": "BS Chemical"}, {"product": "Zaeda Rang", "category": "Spices", "supplier": "BS Chemical"}, {"product": "Ketchup 10 gm", "category": "Sauce", "supplier": "Sheraz Mutton"}, {"product": "Mayonnaise 2ltr", "category": "Sauce", "supplier": "Salman Dispossible"}, {"product": "Ketchup", "category": "Sauce", "supplier": "Malik Brothers"}, {"product": "Chilli Gaelic", "category": "Sauce", "supplier": "Jamal Gas"}, {"product": "National Mayo", "category": "Sauce", "supplier": "I.H Packages"}, {"product": "Tomato", "category": "Vegetable", "supplier": "Hassan Zai Vagetables"}, {"product": "Cucumber", "category": "Vegetable", "supplier": "Hassan Zai Vagetables"}, {"product": "Hari Mirch", "category": "Vegetable", "supplier": "SS Masal"}, {"product": "Onion", "category": "Vegetable", "supplier": "Hassan Zai Vagetables"}, {"product": "Dhanya", "category": "Vegetable", "supplier": "Hassan Zai Vagetables"}, {"product": "Adrak", "category": "Vegetable", "supplier": "Hassan Zai Vagetables"}, {"product": "Lassan Chila howa", "category": "Vegetable", "supplier": "Hassan Zai Vagetables"}, {"product": "Lemon", "category": "Vegetable", "supplier": "Hassan Zai Vagetables"}, {"product": "Gobi", "category": "Vegetable", "supplier": "Hassan Zai Vagetables"}, {"product": "Carrot", "category": "Vegetable", "supplier": "Hassan Zai Vagetables"}, {"product": "Papaya", "category": "Vegetable", "supplier": "Hassan Zai Vagetables"}, {"product": "Shimla Mirch", "category": "Vegetable", "supplier": "SS Masal"}, {"product": "Lassan Sabut", "category": "Vegetable", "supplier": "Hassan Zai Vagetables"}, {"product": "Malir Mirch", "category": "Vegetable", "supplier": "SS Masal"}, {"product": "Chukandar", "category": "Vegetable", "supplier": "Hassan Zai Vagetables"}, {"product": "Podina", "category": "Vegetable", "supplier": "Hassan Zai Vagetables"}, {"product": "Fine Ata", "category": "Tandoor", "supplier": "Premier Aata"}, {"product": "Chakki Ata", "category": "Tandoor", "supplier": "Premier Aata"}, {"product": "Meda", "category": "Tandoor", "supplier": "Premier Aata"}, {"product": "Namak", "category": "Tandoor", "supplier": "Premier Aata"}, {"product": "Soda", "category": "Tandoor", "supplier": "Premier Aata"}, {"product": "White Till", "category": "Tandoor", "supplier": "Premier Aata"}, {"product": "Sugar", "category": "Tandoor", "supplier": "Premier Aata"}, {"product": "Chicken", "category": "Appetizer", "supplier": "Lahori Chicken"}, {"product": "Wings", "category": "Appetizer", "supplier": "Amir Chicken"}, {"product": "Fries", "category": "Appetizer", "supplier": "Fry Me Fries"}, {"product": "Bread Crums", "category": "Appetizer", "supplier": "Fry Me Fries"}, {"product": "Nuggets", "category": "Appetizer", "supplier": "Fry Me Fries"}, {"product": "Fish Fillet", "category": "Appetizer", "supplier": "Azhar Meat"}, {"product": "Garlic Powder", "category": "Appetizer", "supplier": "SS Masal"}, {"product": "Adrak Powder", "category": "Appetizer", "supplier": "SS Masal"}, {"product": "Baking Powder", "category": "Appetizer", "supplier": "SS Masal"}, {"product": "Mustard Paste", "category": "Appetizer", "supplier": "Fry Me Fries"}, {"product": "Black Paper", "category": "Appetizer", "supplier": "Amir Chicken"}, {"product": "White Pepper", "category": "Appetizer", "supplier": "SS Masal"}, {"product": "Tatri", "category": "Appetizer", "supplier": "SS Masal"}, {"product": "Salt / Namak", "category": "Appetizer", "supplier": "Premier Aata"}, {"product": "Chicken Powder", "category": "Appetizer", "supplier": "SS Masal"}, {"product": "Lal Mirch Powder", "category": "Appetizer", "supplier": "SS Masal"}, {"product": "Koyla", "category": "Other Items", "supplier": "Razaq Koyla"}];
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

  const result = {
    ok: true,
    suppliersCreated: 0,
    suppliersExisting: 0,
    productsUpdated: 0,
    productsFailed: 0,
    productsMissing: 0,
    errors: [],
  };

  // Load existing suppliers (paginate)
  const supplierByName = {};
  let page = 1;
  while (page <= 20) {
    const res = await fetch('/api/warehouse/supplier?limit=100&page=' + page + '&status=all', {
      headers, credentials: 'include'
    });
    const data = await res.json();
    const rows = data?.data || [];
    if (!Array.isArray(rows) || !rows.length) break;
    for (const s of rows) {
      const key = String(s.name || '').trim().toLowerCase();
      if (key) supplierByName[key] = s.id;
    }
    const total = data?.pagination?.total || rows.length;
    if (page * 100 >= total) break;
    page += 1;
  }

  for (const name of VENDORS) {
    const key = name.trim().toLowerCase();
    if (supplierByName[key]) {
      result.suppliersExisting += 1;
      continue;
    }
    const created = await fetch('/api/warehouse/supplier', {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify({
        name,
        companyName: name,
        country: 'Pakistan',
        city: 'Karachi',
        status: 'active',
        paymentTerms: 'Net 30',
        notes: 'Imported from Bisons ERP sheet',
      }),
    });
    let data = null;
    try { data = await created.json(); } catch (_) {}
    const id = data?.data?.id || data?.id;
    if (created.status >= 200 && created.status < 300 && id) {
      supplierByName[key] = id;
      result.suppliersCreated += 1;
    } else {
      // maybe duplicate — refresh list once
      const again = await fetch('/api/warehouse/supplier?limit=200&page=1&status=all', {
        headers, credentials: 'include'
      }).then(r => r.json());
      for (const s of (again?.data || [])) {
        const k = String(s.name || '').trim().toLowerCase();
        if (k) supplierByName[k] = s.id;
      }
      if (supplierByName[key]) {
        result.suppliersExisting += 1;
      } else {
        result.errors.push('supplier create failed: ' + name + ' :: ' + (data?.message || created.status));
      }
    }
  }

  // Load products
  const productsByName = {};
  page = 1;
  while (page <= 20) {
    const res = await fetch('/api/warehouse/products?limit=100&page=' + page, {
      headers, credentials: 'include'
    });
    const data = await res.json();
    const rows = data?.data || [];
    if (!Array.isArray(rows) || !rows.length) break;
    for (const p of rows) {
      const key = String(p.name || '').trim().toLowerCase();
      if (!productsByName[key]) productsByName[key] = [];
      productsByName[key].push(p);
    }
    const total = data?.pagination?.total || data?.count || rows.length;
    if (page * 100 >= total) break;
    page += 1;
  }

  const usedIds = new Set();
  for (const a of ASSIGNMENTS) {
    const pKey = a.product.trim().toLowerCase();
    const sKey = a.supplier.trim().toLowerCase();
    const supplierId = supplierByName[sKey];
    const candidates = (productsByName[pKey] || []).filter(p => !usedIds.has(p.id));
    const prod = candidates[0];
    if (!prod) {
      result.productsMissing += 1;
      if (result.errors.length < 30) result.errors.push('product missing: ' + a.product);
      continue;
    }
    if (!supplierId) {
      result.productsFailed += 1;
      if (result.errors.length < 30) result.errors.push('supplier missing for: ' + a.supplier);
      continue;
    }
    usedIds.add(prod.id);

    const body = {
      name: prod.name,
      categoryId: prod.categoryId,
      supplierId,
      supplierName: a.supplier,
      costPrice: prod.costPrice ?? 0,
      sellingPrice: prod.sellingPrice ?? 0,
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
      result.productsUpdated += 1;
    } else {
      result.productsFailed += 1;
      if (result.errors.length < 30) {
        result.errors.push((data?.message || ('HTTP ' + res.status)) + ' :: ' + a.product);
      }
    }
  }

  result.supplierCount = Object.keys(supplierByName).length;
  return JSON.stringify(result);
})()
