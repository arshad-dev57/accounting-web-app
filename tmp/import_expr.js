
(async () => {
  const DATA = [{"category": "Koyla Karahi", "products": ["Mutton", "Mughaz", "Whole Chicken", "Bonless Chicken", "Prawn"]}, {"category": "BBQ", "products": ["Chicken Tikka Leg", "Chicken Drum Stick", "Bonless Chicken", "Beaf Meat", "Beaf Fat", "Chicken Tikka Chest"]}, {"category": "Cold Drink", "products": ["Pepsi Regular Tin", "Pepsi Zero Regular Tin", "7up Regular Tin", "7up Zero Regular Tin", "Dew Regular Tin", "Mirinda Regular Tin", "Pakola Water Small", "Pakola Water Large", "Pakola Regular Tin", "Apple Sidra Regular Tin", "1.5 Coldrink"]}, {"category": "Dairy", "products": ["Good Milk", "Full Dairy Cream", "Yogurt (Dahi)", "Powder Milk", "Nur Pur Cream", "Unsalted Butter", "Nur Pur Milk", "Chedder Cheese", "Mozzarella Cheese"]}, {"category": "Cooking Oil", "products": ["Tohfa Cooking Oil", "Millan Palm Oil", "Tohfa Ghee"]}, {"category": "Spices", "products": ["Cutter Mirch (karahi)", "Garam Masala (karahi)", "Garam Masala (BBQ)", "Black Pepper (karahi)", "White Pepper", "Chat Masala", "Mustard Powder", "Dhanya Powder", "Zeera Powder", "Coconut Powder", "Chicken Powder", "Laal Mirch Powder", "Black & White Pepper", "Imli Packet", "Acid (Sirka)", "Zeera Cutter", "Brown Onion", "Yeast", "Fish Masala", "Lal Mirch Sabut", "Green color", "Lal Color", "Zaeda Rang"]}, {"category": "Sauce", "products": ["Ketchup 10 gm", "Mayonnaise 2ltr", "Ketchup", "Chilli Gaelic", "National Mayo"]}, {"category": "Vegetable", "products": ["Tomato", "Cucumber", "Hari Mirch", "Onion", "Dhanya", "Adrak", "Lassan Chila howa", "Lemon", "Gobi", "Carrot", "Papaya", "Shimla Mirch", "Lassan Sabut", "Malir Mirch", "Chukandar", "Podina"]}, {"category": "Tandoor", "products": ["Fine Ata", "Chakki Ata", "Meda", "Namak", "Soda", "White Till", "Sugar"]}, {"category": "Appetizer", "products": ["Chicken", "Wings", "Fries", "Bread Crums", "Nuggets", "Fish Fillet", "Garlic Powder", "Adrak Powder", "Baking Powder", "Mustard Paste", "Black Paper", "White Pepper", "Tatri", "Salt / Namak", "Chicken Powder", "Lal Mirch Powder"]}, {"category": "Other Items", "products": ["Koyla"]}];
  const token = localStorage.getItem('auth_token') || '';
  const companyId = localStorage.getItem('company_id')
    || localStorage.getItem('activeCompanyId')
    || localStorage.getItem('selectedCompanyId')
    || '';
  if (!token) return JSON.stringify({ ok: false, error: 'Not authenticated in this tab' });

  const headers = {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer ' + token,
    'X-Company-Id': companyId,
  };

  async function post(path, body) {
    const res = await fetch(path, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: JSON.stringify(body),
    });
    let data = null;
    try { data = await res.json(); } catch (_) { data = null; }
    return { status: res.status, data };
  }

  async function get(path) {
    const res = await fetch(path, { headers, credentials: 'include' });
    let data = null;
    try { data = await res.json(); } catch (_) { data = null; }
    return { status: res.status, data };
  }

  const result = {
    ok: true,
    categoriesCreated: 0,
    categoriesExisting: 0,
    productsCreated: 0,
    productsFailed: 0,
    errors: [],
  };

  // Resolve existing categories map
  const catListRes = await get('/api/warehouse/categories?limit=500');
  const existingCats = {};
  const catPayload = catListRes.data?.data || catListRes.data?.categories || catListRes.data || [];
  const catArr = Array.isArray(catPayload) ? catPayload : (catPayload.items || catPayload.rows || []);
  for (const c of catArr) {
    if (c && c.name) existingCats[String(c.name).toLowerCase()] = c.id;
  }

  const catIds = {};
  for (const block of DATA) {
    const name = block.category;
    const key = name.toLowerCase();
    if (existingCats[key]) {
      catIds[name] = existingCats[key];
      result.categoriesExisting += 1;
      continue;
    }
    const created = await post('/api/warehouse/categories', {
      name,
      description: 'Imported from Bisons ERP sheet',
    });
    const id = created.data?.data?.id || created.data?.id;
    if (created.status >= 200 && created.status < 300 && id) {
      catIds[name] = id;
      existingCats[key] = id;
      result.categoriesCreated += 1;
    } else {
      // maybe already exists — refetch name match
      const msg = created.data?.message || ('category create failed: ' + name);
      // try list again for this name
      const again = await get('/api/warehouse/categories?limit=500');
      const againPayload = again.data?.data || again.data?.categories || again.data || [];
      const againArr = Array.isArray(againPayload) ? againPayload : (againPayload.items || []);
      let found = null;
      for (const c of againArr) {
        if (c && String(c.name).toLowerCase() === key) { found = c.id; break; }
      }
      if (found) {
        catIds[name] = found;
        existingCats[key] = found;
        result.categoriesExisting += 1;
      } else {
        result.errors.push(msg);
      }
    }
  }

  let skuN = 1;
  for (const block of DATA) {
    const catId = catIds[block.category];
    if (!catId) {
      result.errors.push('No category id for ' + block.category);
      continue;
    }
    for (const pname of block.products) {
      const sku = 'BIS-' + String(skuN).padStart(4, '0');
      skuN += 1;
      const body = {
        name: pname,
        categoryId: catId,
        currentStock: 0,
        availableStock: 0,
        costPrice: 0,
        sellingPrice: 0,
        stockUnitName: 'Pcs',
        salesUnitName: 'Pcs',
        purchaseUnitName: 'Pcs',
        trackInventory: true,
        showInPos: true,
        itemType: 'READY_ITEM',
        productType: 'Physical',
        currencyCode: 'PKR',
        taxType: 'Exclusive',
        rackLocationName: 'A-1-B1',
        countryOfOriginName: 'Pakistan',
        sku,
      };
      const created = await post('/api/warehouse/products', body);
      if (created.status >= 200 && created.status < 300) {
        result.productsCreated += 1;
      } else {
        result.productsFailed += 1;
        const msg = (created.data && created.data.message) || ('product failed: ' + pname);
        if (result.errors.length < 25) result.errors.push(msg + ' (' + pname + ')');
      }
    }
  }

  // Never return token/company secrets
  return JSON.stringify(result);
})()
