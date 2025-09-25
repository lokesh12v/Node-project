import inquirer from "inquirer";
import { JsonDB, Config } from "node-json-db";

// Database setup
const db = new JsonDB(new Config("Data/inventory", true, true, "/"));

// Pagination globals
let currentPage = 0;
const pageLimit = 5;

// DB Init
async function initDB() {
  
  try {
    await db.getData("/products");
  } catch {
    await db.push("/products", []);
  }

  try {
    await db.getData("/variants");
  } catch {
    await db.push("/variants", []);
  }

  try {
    await db.getData("/inventory");
  } catch {
    await db.push("/inventory", []);
  }
}

// Helpers
async function getProducts() {
  return await db.getData("/products").catch(() => []);
}
async function getVariants() {
  return await db.getData("/variants").catch(() => []);
}
async function getInventory() {
  return await db.getData("/inventory").catch(() => []);
}

// MAIN MENU 
async function mainMenu() {
  let exit = false;
  while (!exit) {
    const { choice } = await inquirer.prompt([
      {
        type: "list",
        name: "choice",
        message: "Main Menu",
        choices: ["Product List", "Inventory", "Exit"]
      }
    ]);

    if (choice === "Product List") {
      await productListMenu();
    } else if (choice === "Inventory") {
      await Inventory();
    } else {
      exit = true;
    }
  }
}

// PRODUCT LIST 
async function productListMenu() {
  const products = await getProducts();
  const totalPages = Math.ceil(products.length / pageLimit);

  let back = false;
  while (!back) {
    const start = currentPage * pageLimit;
    const paginated = products.slice(start, start + pageLimit);

    const { selected } = await inquirer.prompt([
      {
        type: "list",
        loop: false,
        name: "selected",
        message: `Products (Page ${currentPage + 1}/${totalPages || 1}):`,
        choices: [
          ...paginated.map((p) => ({
            name: p.name,
            value: p.id
          })),
          ...(currentPage > 0
            ? [{ name: "< Previous Page", value: "previous" }]
            : []),
          ...(currentPage < totalPages - 1
            ? [{ name: "> Next Page", value: "next" }]
            : []),
          { name: "+ Add Product", value: "add" },
          { name: "<- Go Back", value: "back" }
        ]
      }
    ]);

    if (selected === "back") {
      back = true;
    } else if (selected === "add") {
      await addProduct();
    } else if (selected === "previous") {
      currentPage--;
    } else if (selected === "next") {
      currentPage++;
    } else {
      const product = products.find((p) => p.id === selected);
      if (product) {
        await productDetailMenu(product);
      }
    }
  }
}

// Add Product
async function addProduct() {
  const { name } = await inquirer.prompt([
    {
      type: "input",
      name: "name",
      message: "Enter product name (or type 'back' to cancel):"
    }
  ]);

  if (name.toLowerCase() === "back") {
    console.log("\nReturning to Product List...\n");
    return;
  }

  const products = await getProducts();
  const newId = products.length
    ? Math.max(...products.map((p) => p.id)) + 1
    : 1;

  const newProduct = { id: newId, name };
  products.push(newProduct);
  await db.push("/products", products);

  console.log(`✅ Product "${name}" added with ID: ${newId}\n`);
}

// PRODUCT DETAIL 
async function productDetailMenu(product) {
  let back = false;
  while (!back) {
    const { action } = await inquirer.prompt([
      {
        type: "list",
        loop: false,
        name: "action",
        message: `Product: ${product.name} (ID: ${product.id})`,
        choices: ["List Variants", "Add Variant", "Go Back"]
      }
    ]);

    if (action === "Go Back") back = true;
    else if (action === "List Variants") await listVariants(product);
    else if (action === "Add Variant") await addVariant(product);
  }
}

async function listVariants(product) {
  const variants = await getVariants();
  const productVariants = variants.filter((v) => v.product_id === product.id);

  if (productVariants.length === 0) {
    console.log(`\n No variants for "${product.name}".\n`);
    return;
  }

  console.log(`\nVariants of ${product.name}:`);
  productVariants.forEach((v) => {
    console.log(
      `- Variant ID: ${v.variant_id} | Variant Name: ${v.variant_name}`
    );
  });
  console.log("");
}

async function addVariant(product) {
  const { variant_name } = await inquirer.prompt([
    {
      type: "input",
      name: "variant_name",
      message: "Enter variant name (or type 'back' to cancel):"
    }
  ]);

  if (variant_name.toLowerCase() === "back") {
    console.log("\nReturning to Product Menu...\n");
    return;
  }

  const variants = await getVariants();
  const productVariants = variants.filter((v) => v.product_id === product.id);

  const newVariantId = productVariants.length
    ? Math.max(...productVariants.map((v) => v.variant_id)) + 1
    : 1;

  const newVariant = {
    variant_id: newVariantId,
    variant_name,
    product_id: product.id,
    product_name: product.name
  };

  variants.push(newVariant);
  await db.push("/variants", variants);

  console.log(
    `✅ Variant "${variant_name}" added to "${product.name}" (Product ID: ${product.id}, Variant ID: ${newVariantId}).\n`
  );
}

// INVENTORY 
async function Inventory() {
  let back = false;
  while (!back) {
    const { inventory } = await inquirer.prompt([
      {
        type: "list",
        name: "inventory",
        message: "Inventory Menu",
        choices: ["View Inventory", "Add Inventory", "Update Inventory", "<- Go Back"]
      }
    ]);

    if (inventory === "View Inventory") {
      await viewInventory();
    } else if (inventory === "Add Inventory") {
      await addInventory();
    } else if (inventory === "Update Inventory") {
      await updateInventory();
    } else {
      back = true;
    }
  }
}

// View Inventory
// View Inventory (Grouped by Product -> Variant -> Batches)
async function viewInventory() {
  const inventory = await getInventory();

  if (inventory.length === 0) {
    console.log("\nNo inventory available.\n");
    return;
  }

  // Group by product -> variant
  const grouped = {};
  for (const item of inventory) {
    if (!grouped[item.product_name]) grouped[item.product_name] = {};
    if (!grouped[item.product_name][item.variant_name])
      grouped[item.product_name][item.variant_name] = [];

    grouped[item.product_name][item.variant_name].push(item);
  }

  console.log("\nInventory:");
  for (const [productName, variants] of Object.entries(grouped)) {
    console.log(`Product: ${productName}`);
    for (const [variantName, batches] of Object.entries(variants)) {
      console.log(`  Variant: ${variantName}`);
      batches.forEach((batch) => {
        console.log(
          `    - Batch: ${batch.batch_code} | Price: ${batch.price} | Qty: ${batch.quantity}`
        );
      });
    }
  }
  console.log("");
}


// Add Inventory
async function addInventory() {
  const products = await getProducts();
  const variants = await getVariants();
  const inventory = await getInventory();

  if (products.length === 0 || variants.length === 0) {
    console.log("\nPlease add products and variants first!\n");
    return;
  }

  // Step 1: Choose Product (Paginated)
  let product = null;
  let currentPage = 0;
  const pageLimit = 5;

  while (!product) {
    const totalPages = Math.ceil(products.length / pageLimit);
    const start = currentPage * pageLimit;
    const paginated = products.slice(start, start + pageLimit);

    const { productChoice } = await inquirer.prompt([
      {
        type: "list",
        name: "productChoice",
        message: `Select Product (Page ${currentPage + 1}/${totalPages || 1}):`,
        choices: [
          ...paginated.map((p) => ({ name: p.name, value: p.id })),
          ...(currentPage > 0
            ? [{ name: "< Previous Page", value: "previous" }]
            : []),
          ...(currentPage < totalPages - 1
            ? [{ name: "> Next Page", value: "next" }]
            : []),
          { name: "<- Go Back", value: "back" }
        ]
      }
    ]);

    if (productChoice === "back") return;
    else if (productChoice === "previous") currentPage--;
    else if (productChoice === "next") currentPage++;
    else product = products.find((p) => p.id === productChoice);
  }

  // Step 2: Choose Variant
  const productVariants = variants.filter((v) => v.product_id === product.id);
  if (productVariants.length === 0) {
    console.log("\nNo variants for this product. Please add a variant first.\n");
    return;
  }

  const { variantId } = await inquirer.prompt([
    {
      type: "list",
      name: "variantId",
      message: "Select Variant:",
      choices: [
        ...productVariants.map((v) => ({
          name: v.variant_name,
          value: v.variant_id
        })),
        { name: "<- Go Back", value: "back" }
      ]
    }
  ]);
  if (variantId === "back") return;

  const variant = variants.find(
    (v) => v.product_id === product.id && v.variant_id === variantId
  );

  // Step 3: Check if this product + variant already exists in inventory
  const existingEntries = inventory.filter(
    (i) => i.product_id === product.id && i.variant_id === variantId
  );

  let price;
  if (existingEntries.length === 0) {
    // First time for this product + variant → ask price
    const { inputPrice } = await inquirer.prompt([
      { type: "input", name: "inputPrice", message: "Enter Price (or 'back' to cancel):" }
    ]);
    if (inputPrice.toLowerCase && inputPrice.toLowerCase() === "back") return;
    price = Number(inputPrice);
  } else {
    // Reuse existing price
    price = existingEntries[0].price;
    console.log(`ℹ️ Using existing price: ${price}`);
  }

  // Step 4: Always ask Batch Code (must be unique) and Quantity
  let batch_code = "";
  while (true) {
    const { inputCode } = await inquirer.prompt([
      { type: "input", name: "inputCode", message: "Enter Batch Code (or 'back' to cancel):" }
    ]);

    if (inputCode.toLowerCase() === "back") return;

    const exists = inventory.some(
      (i) => i.product_id === product.id && i.variant_id === variantId && i.batch_code === inputCode
    );

    if (exists) {
      console.log(`⚠️ Batch code "${inputCode}" already exists for this product + variant. Try again.`);
    } else {
      batch_code = inputCode;
      break;
    }
  }

  const { quantity } = await inquirer.prompt([
    { type: "input", name: "quantity", message: "Enter Quantity (or 'back' to cancel):" }
  ]);
  if (quantity.toLowerCase && quantity.toLowerCase() === "back") return;

  // Step 5: Create new entry
  const newEntry = {
    batch_code,
    product_id: product.id,
    product_name: product.name,
    variant_id: variant.variant_id,
    variant_name: variant.variant_name,
    price,
    quantity: Number(quantity)
  };

  inventory.push(newEntry);
  await db.push("/inventory", inventory);

  console.log(
    `✅ Inventory Added: Batch ${batch_code} | Product: ${product.name} | Variant: ${variant.variant_name} | Price: ${price} | Qty: ${quantity}\n`
  );
}


// Update Inventory
// Update Inventory (Select Product -> Variant -> Batch)
async function updateInventory() {
  const inventory = await getInventory();
  if (inventory.length === 0) {
    console.log("\nNo inventory available to update.\n");
    return;
  }

  const products = [...new Map(inventory.map(i => [i.product_id, {
    product_id: i.product_id,
    product_name: i.product_name
  }])).values()];

  // Step 1: Choose Product
  const { productId } = await inquirer.prompt([
    {
      type: "list",
      name: "productId",
      message: "Select Product:",
      choices: [
        ...products.map(p => ({ name: p.product_name, value: p.product_id })),
        { name: "<- Go Back", value: "back" }
      ]
    }
  ]);
  if (productId === "back") return;

  // Step 2: Choose Variant
  const variants = [...new Map(inventory
    .filter(i => i.product_id === productId)
    .map(i => [i.variant_id, {
      variant_id: i.variant_id,
      variant_name: i.variant_name
    }])
  ).values()];

  const { variantId } = await inquirer.prompt([
    {
      type: "list",
      name: "variantId",
      message: "Select Variant:",
      choices: [
        ...variants.map(v => ({ name: v.variant_name, value: v.variant_id })),
        { name: "<- Go Back", value: "back" }
      ]
    }
  ]);
  if (variantId === "back") return;

  // Step 3: Choose Batch
  const batches = inventory.filter(i => i.product_id === productId && i.variant_id === variantId);

  const { batchIndex } = await inquirer.prompt([
    {
      type: "list",
      name: "batchIndex",
      message: "Select Batch to Update:",
      choices: [
        ...batches.map((b, idx) => ({
          name: `Batch: ${b.batch_code} | Price: ${b.price} | Qty: ${b.quantity}`,
          value: idx
        })),
        { name: "<- Go Back", value: "back" }
      ]
    }
  ]);
  if (batchIndex === "back") return;

  // Step 4: Update Price & Quantity
  const { newPrice, newQuantity } = await inquirer.prompt([
    { type: "input", name: "newPrice", message: "Enter New Price (or leave blank to keep same):" },
    { type: "input", name: "newQuantity", message: "Enter New Quantity (or leave blank to keep same):" }
  ]);

  if (newPrice) batches[batchIndex].price = Number(newPrice);
  if (newQuantity) batches[batchIndex].quantity = Number(newQuantity);

  await db.push("/inventory", inventory);

  console.log("\n✅ Inventory updated successfully!\n");
}



// async function updateInventory() {
//   const inventory = await getInventory();
//   if (inventory.length === 0) {
//     console.log("\nNo inventory available to update.\n");
//     return;
//   }

//   const { index } = await inquirer.prompt([
//     {
//       type: "list",
//       name: "index",
//       message: "Select inventory to update:",
//       choices: [
//         ...inventory.map((item, idx) => ({
//           name: `${item.batch_code} | ${item.product_name} | ${item.variant_name} | Price: ${item.price} | Qty: ${item.quantity}`,
//           value: idx
//         })),
//         { name: "<- Go Back", value: "back" }
//       ]
//     }
//   ]);


//   if (index === "back") {
//     console.log("\nReturning to Inventory Menu...\n");
//     return;
//   }

//   const { price, quantity } = await inquirer.prompt([
//     { type: "number", name: "price", message: "Enter New Price:" },
//     { type: "number", name: "quantity", message: "Enter New Quantity:" }
//   ]);

//   inventory[index].price = price;
//   inventory[index].quantity = quantity;

//   await db.push("/inventory", inventory);

//   console.log("\n✅ Inventory updated successfully!\n");
// }

// START 
(async () => {
  await initDB();
  await mainMenu();
})();

















