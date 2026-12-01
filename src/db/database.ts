
import {
  CapacitorSQLite,
  SQLiteConnection,
  SQLiteDBConnection,
} from '@capacitor-community/sqlite';

const DB_NAME = 'my_crm';
const sqlite = new SQLiteConnection(CapacitorSQLite);
let db: SQLiteDBConnection | null = null;

let activeCrmUserId = 'local-expert';

export function setActiveCrmUserId(userId: string): void {
  activeCrmUserId = userId;
}

export function getActiveCrmUserId(): string {
  return activeCrmUserId;
}

export type CustomerRecord = {
  id: number;
  name: string;
  phone: string;
  company: string | null;
  stage: string;
  notes: string | null;
};

export type ProductRecord = {
  id: number;
  name: string;
  code: string;
  category: string | null;
  cost: number;
  price: number;
  stock: number;
  minStock: number;
};

export type OrderItemRecord = {
  id: number;
  productId: number;
  productName: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
};

export type OrderRecord = {
  id: number;
  customerId: number;
  customerName: string;
  total: number;
  discount: number;
  finalTotal: number;
  status: string;
  notes: string | null;
  createdAt: string;
  items: OrderItemRecord[];
};

export type PaymentRecord = {
  id: number;
  customerId: number;
  customerName: string;
  amount: number;
  method: string;
  notes: string | null;
  createdAt: string;
};

export type CustomerBalanceRecord = {
  customerId: number;
  customerName: string;
  phone: string;
  totalOrders: number;
  totalPaid: number;
  balance: number;
};

export type AccountRecord = {
  id: number;
  name: string;
  type: string;
  openingBalance: number;
  notes: string | null;
};

export type ExpenseRecord = {
  id: number;
  accountId: number | null;
  title: string;
  category: string;
  amount: number;
  expenseDate: string;
  notes: string | null;
};

export async function initializeDatabase(): Promise<SQLiteDBConnection> {
  if (db) return db;

  const consistency = await sqlite.checkConnectionsConsistency();
  const connection = await sqlite.isConnection(DB_NAME, false);

  if (consistency.result && connection.result) {
    db = await sqlite.retrieveConnection(DB_NAME, false);
  } else {
    db = await sqlite.createConnection(
      DB_NAME,
      false,
      'no-encryption',
      1,
      false
    );
  }

  await db.open();

  await db.execute(`
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      phone TEXT NOT NULL,
      company TEXT,
      stage TEXT DEFAULT 'مشتری جدید',
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      code TEXT NOT NULL DEFAULT '',
      category TEXT,
      cost REAL NOT NULL DEFAULT 0,
      price REAL NOT NULL DEFAULT 0,
      stock INTEGER NOT NULL DEFAULT 0,
      min_stock INTEGER NOT NULL DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      total REAL NOT NULL DEFAULT 0,
      discount REAL NOT NULL DEFAULT 0,
      final_total REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'ثبت شده',
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(customer_id) REFERENCES customers(id)
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      product_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price REAL NOT NULL,
      unit_cost REAL NOT NULL DEFAULT 0,
      FOREIGN KEY(order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      method TEXT NOT NULL DEFAULT 'نقدی',
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(customer_id) REFERENCES customers(id)
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'نقدی',
      opening_balance REAL NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      account_id INTEGER,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'سایر',
      amount REAL NOT NULL,
      expense_date TEXT NOT NULL DEFAULT CURRENT_DATE,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(account_id) REFERENCES accounts(id)
    );

    CREATE TABLE IF NOT EXISTS cancellation_settlements (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer_id INTEGER NOT NULL,
      order_id INTEGER NOT NULL UNIQUE,
      paid_amount REAL NOT NULL DEFAULT 0,
      refund_amount REAL NOT NULL DEFAULT 0,
      credit_amount REAL NOT NULL DEFAULT 0,
      notes TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(customer_id) REFERENCES customers(id),
      FOREIGN KEY(order_id) REFERENCES orders(id)
    );
    
        CREATE TABLE IF NOT EXISTS crm_users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('expert', 'manager')),
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // افزودن فیلدهای ورود کاربران بدون حذف کاربران قبلی
  const userColumns = await db.query(
    'PRAGMA table_info(crm_users)'
  )

  const existingUserColumns = (userColumns.values || [])
    .map(column => String(column.name))

  if (!existingUserColumns.includes('pin_salt')) {
    await db.execute(
      'ALTER TABLE crm_users ADD COLUMN pin_salt TEXT'
    )
  }

  if (!existingUserColumns.includes('pin_hash')) {
    await db.execute(
      'ALTER TABLE crm_users ADD COLUMN pin_hash TEXT'
    )
  }
  
  // افزودن شناسه مالک به اطلاعات قبلی، بدون حذف داده‌ها
  const ownerTables = [
    'customers',
    'orders',
    'payments',
    'expenses'
  ]

  for (const table of ownerTables) {
    const columns = await db.query(
      `PRAGMA table_info(${table})`
    )

    const hasOwnerId = (columns.values || []).some(
      column => column.name === 'owner_id'
    )

    if (!hasOwnerId) {
      await db.execute(
        `ALTER TABLE ${table} ADD COLUMN owner_id TEXT`
      )
    }
  }

  // ساخت کارشناس پیش‌فرض برای اطلاعات فعلی
  await db.run(
    `INSERT OR IGNORE INTO crm_users
     (id, name, role, is_active)
     VALUES (?, ?, ?, ?)`,
    ['local-expert', 'کارشناس اصلی', 'expert', 1]
  )

  // اتصال اطلاعات قبلی به کارشناس اصلی
  for (const table of ownerTables) {
    await db.run(
      `UPDATE ${table}
       SET owner_id = ?
       WHERE owner_id IS NULL`,
      ['local-expert']
    )
  }
  
  await db.execute('PRAGMA foreign_keys = ON');

  return db;
}

export async function getCustomers(): Promise<CustomerRecord[]> {
  const d = await initializeDatabase();

  const r = await d.query(
    `SELECT id,name,phone,company,stage,notes
     FROM customers
     WHERE owner_id = ?
     ORDER BY id DESC`,
    [getActiveCrmUserId()]
  );

  return (r.values || []) as CustomerRecord[];
}
export async function addCustomer(
  name: string,
  phone: string
): Promise<void> {
  const d = await initializeDatabase();

  await d.run(
    `INSERT INTO customers(name,phone,stage,owner_id)
     VALUES(?,?,?,?)`,
    [
      name.trim(),
      phone.trim(),
      'مشتری جدید',
      getActiveCrmUserId()
    ]
  );
}
export async function updateCustomer(
  id: number,
  name: string,
  phone: string,
  company: string,
  notes: string
): Promise<void> {
  const d = await initializeDatabase();

  await d.run(
    'UPDATE customers SET name=?,phone=?,company=?,notes=?,updated_at=CURRENT_TIMESTAMP WHERE id=?',
    [
      name.trim(),
      phone.trim(),
      company.trim() || null,
      notes.trim() || null,
      id
    ]
  );
}

// حذف مشتری و بازگرداندن موجودی سفارش‌های فعال به انبار

export async function deleteCustomer(id: number): Promise<void> {
  const d = await initializeDatabase()
  let transactionStarted = false

  try {
    await d.beginTransaction()
    transactionStarted = true

    const customerResult = await d.query(
      'SELECT id FROM customers WHERE id = ?',
      [id]
    )

    if (!customerResult.values?.length) {
      throw new Error('مشتری پیدا نشد.')
    }

    const ordersResult = await d.query(
      'SELECT id FROM orders WHERE customer_id = ?',
      [id]
    )

    const orderIds = (ordersResult.values || []).map(
      order => Number(order.id)
    )

    // بازگرداندن موجودی سفارش‌های فعال
    const activeOrders = await d.query(
      `SELECT id FROM orders
       WHERE customer_id = ? AND status != 'لغو شده'`,
      [id]
    )

    for (const order of activeOrders.values || []) {
      const items = await d.query(
        `SELECT product_id AS productId, quantity
         FROM order_items WHERE order_id = ?`,
        [Number(order.id)]
      )

      for (const item of items.values || []) {
        const productId = Number(item.productId || 0)
        const quantity = Number(item.quantity || 0)

        if (productId > 0 && quantity > 0) {
          await d.run(
            `UPDATE products
             SET stock = stock + ?
             WHERE id = ?`,
            [quantity, productId],
            false
          )
        }
      }
    }

    // بررسی وجود جدول‌های اختیاری
    const tableExists = async (table: string): Promise<boolean> => {
      const result = await d.query(
        `SELECT name FROM sqlite_master
         WHERE type = 'table' AND name = ?`,
        [table]
      )
      return !!result.values?.length
    }

    const tables = [
      'follow_ups',
      'installments',
      'cancellation_settlements',
      'refunds',
      'customer_credits'
    ]

    const existing: Record<string, boolean> = {}

    for (const table of tables) {
      existing[table] = await tableExists(table)
    }

    // حذف اطلاعات وابسته به مشتری و سفارش‌ها
    for (const orderId of orderIds) {
      if (existing.installments) {
        await d.run(
          'DELETE FROM installments WHERE order_id = ?',
          [orderId],
          false
        )
      }

      if (existing.cancellation_settlements) {
        await d.run(
          'DELETE FROM cancellation_settlements WHERE order_id = ?',
          [orderId],
          false
        )
      }

      if (existing.refunds) {
        await d.run(
          'DELETE FROM refunds WHERE order_id = ?',
          [orderId],
          false
        )
      }

      if (existing.customer_credits) {
        await d.run(
          'DELETE FROM customer_credits WHERE order_id = ?',
          [orderId],
          false
        )
      }

      await d.run(
        'DELETE FROM order_items WHERE order_id = ?',
        [orderId],
        false
      )
    }

    if (existing.follow_ups) {
      await d.run(
        'DELETE FROM follow_ups WHERE customer_id = ?',
        [id],
        false
      )
    }

    if (existing.installments) {
      await d.run(
        'DELETE FROM installments WHERE customer_id = ?',
        [id],
        false
      )
    }

    if (existing.cancellation_settlements) {
      await d.run(
        'DELETE FROM cancellation_settlements WHERE customer_id = ?',
        [id],
        false
      )
    }

    if (existing.refunds) {
      await d.run(
        'DELETE FROM refunds WHERE customer_id = ?',
        [id],
        false
      )
    }

    if (existing.customer_credits) {
      await d.run(
        'DELETE FROM customer_credits WHERE customer_id = ?',
        [id],
        false
      )
    }

    await d.run(
      'DELETE FROM payments WHERE customer_id = ?',
      [id],
      false
    )

    await d.run(
      'DELETE FROM orders WHERE customer_id = ?',
      [id],
      false
    )

    await d.run(
      'DELETE FROM customers WHERE id = ?',
      [id],
      false
    )

    await d.commitTransaction()
    transactionStarted = false
  } catch (error) {
    if (transactionStarted) {
      try {
        await d.rollbackTransaction()
      } catch {}
    }

    throw error
  }
}

export async function getProducts(): Promise<ProductRecord[]> {
  const d = await initializeDatabase();

  const r = await d.query(
    'SELECT id,name,code,category,cost,price,stock,min_stock AS minStock FROM products ORDER BY id DESC'
  );

  return (r.values || []) as ProductRecord[];
}

export async function addProduct(
  name: string,
  code: string,
  category: string,
  cost: number,
  price: number,
  stock: number,
  minStock: number
): Promise<void> {
  const d = await initializeDatabase();

  await d.run(
    'INSERT INTO products(name,code,category,cost,price,stock,min_stock) VALUES(?,?,?,?,?,?,?)',
    [
      name.trim(),
      code.trim(),
      category.trim() || null,
      cost,
      price,
      stock,
      minStock
    ]
  );
}

export async function updateProduct(
  id: number,
  name: string,
  code: string,
  category: string,
  cost: number,
  price: number,
  stock: number,
  minStock: number
): Promise<void> {
  const d = await initializeDatabase();

  await d.run(
    'UPDATE products SET name=?,code=?,category=?,cost=?,price=?,stock=?,min_stock=?,updated_at=CURRENT_TIMESTAMP WHERE id=?',
    [
      name.trim(),
      code.trim(),
      category.trim() || null,
      cost,
      price,
      stock,
      minStock,
      id
    ]
  );
}

export async function deleteProduct(id: number): Promise<void> {
  const d = await initializeDatabase();

  await d.run('DELETE FROM products WHERE id=?', [id]);
}

export async function getOrders(): Promise<OrderRecord[]> {
  const d = await initializeDatabase();

  const result = await d.query(`
    SELECT
      o.id,
      o.customer_id AS customerId,
      c.name AS customerName,
      o.total,
      o.discount,
      o.final_total AS finalTotal,
      o.status,
      o.notes,
      o.created_at AS createdAt
    FROM orders o
LEFT JOIN customers c ON c.id = o.customer_id
WHERE o.owner_id = ?
ORDER BY o.id DESC
  `, [getActiveCrmUserId()]);

  const orders = (result.values || []) as Omit<OrderRecord, 'items'>[];
  const output: OrderRecord[] = [];

  for (const order of orders) {
    const itemsResult = await d.query(
      `SELECT
        id,
        product_id AS productId,
        product_name AS productName,
        quantity,
        unit_price AS unitPrice,
        unit_cost AS unitCost
      FROM order_items
      WHERE order_id = ?
      ORDER BY id ASC`,
      [order.id]
    );

    output.push({
      ...order,
      customerName: order.customerName || 'مشتری حذف‌شده',
      items: (itemsResult.values || []) as OrderItemRecord[]
    });
  }

  return output;
}

export async function addOrder(
  customerId: number,
  items: { productId: number; quantity: number }[],
  discount: number,
  notes: string
): Promise<void> {
  const d = await initializeDatabase();

  if (!items.length) {
    throw new Error('سفارش باید حداقل یک محصول داشته باشد.');
  }

  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new Error('مشتری معتبر نیست.');
  }

  if (!Number.isFinite(discount) || discount < 0) {
    throw new Error('مبلغ تخفیف معتبر نیست.');
  }

  const customer = await d.query(
    'SELECT id FROM customers WHERE id = ?',
    [customerId]
  );

  if (!customer.values?.length) {
    throw new Error('مشتری پیدا نشد.');
  }

  const preparedItems: {
    productId: number;
    productName: string;
    quantity: number;
    unitPrice: number;
    unitCost: number;
  }[] = [];

  let total = 0;

  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      throw new Error('تعداد محصول باید عدد صحیح و بیشتر از صفر باشد.');
    }

    const result = await d.query(
      'SELECT id,name,price,cost,stock FROM products WHERE id = ?',
      [item.productId]
    );

    const product = result.values?.[0] as {
      id: number;
      name: string;
      price: number;
      cost: number;
      stock: number;
    } | undefined;

    if (!product) {
      throw new Error('یکی از محصولات پیدا نشد.');
    }

    if (product.stock < item.quantity) {
      throw new Error(`موجودی محصول ${product.name} کافی نیست.`);
    }

    preparedItems.push({
      productId: product.id,
      productName: product.name,
      quantity: item.quantity,
      unitPrice: product.price,
      unitCost: product.cost
    });

    total += product.price * item.quantity;
  }

  if (discount > total) {
    throw new Error('تخفیف نمی‌تواند بیشتر از مبلغ سفارش باشد.');
  }

  const finalTotal = total - discount;
  let transactionStarted = false;

  try {
    await d.beginTransaction();
    transactionStarted = true;

    const orderResult = await d.run(
      `INSERT INTO orders
       (customer_id,total,discount,final_total,status,notes)
       VALUES(?,?,?,?,?,?)`,
      [
        customerId,
        total,
        discount,
        finalTotal,
        'ثبت شده',
        notes.trim() || null
      ],
      false
    );

    const orderId = orderResult.changes?.lastId;

    if (!orderId) {
      throw new Error('ثبت سفارش انجام نشد.');
    }

    for (const item of preparedItems) {
      await d.run(
        `INSERT INTO order_items
         (order_id,product_id,product_name,quantity,unit_price,unit_cost)
         VALUES(?,?,?,?,?,?)`,
        [
          orderId,
          item.productId,
          item.productName,
          item.quantity,
          item.unitPrice,
          item.unitCost
        ],
        false
      );

      const stockUpdate = await d.run(
        `UPDATE products
         SET stock = stock - ?, updated_at = CURRENT_TIMESTAMP
         WHERE id = ? AND stock >= ?`,
        [item.quantity, item.productId, item.quantity],
        false
      );

      if (stockUpdate.changes?.changes !== 1) {
        throw new Error(`موجودی محصول ${item.productName} کافی نیست.`);
      }
    }

    await d.commitTransaction();
    transactionStarted = false;

  } catch (error) {
    if (transactionStarted) {
      try {
        await d.rollbackTransaction();
      } catch {
        // حفظ خطای اصلی
      }
    }

    throw error;
  }
}

export async function updateOrderStatus(
  id: number,
  status: string
): Promise<void> {
  const allowed = [
    'ثبت شده',
    'در حال آماده‌سازی',
    'ارسال شده',
    'تحویل شده',
    'لغو شده'
  ];

  if (!allowed.includes(status)) {
    throw new Error('وضعیت سفارش معتبر نیست.');
  }

  const d = await initializeDatabase();
  let transactionStarted = false;

  try {
    await d.beginTransaction();
    transactionStarted = true;

    const orderResult = await d.query(
      'SELECT id,status FROM orders WHERE id=?',
      [id]
    );

    const order = orderResult.values?.[0] as
      | { id: number; status: string }
      | undefined;

    if (!order) {
      throw new Error('سفارش پیدا نشد.');
    }

    if (order.status === 'لغو شده') {
      if (status !== 'لغو شده') {
        throw new Error(
          'سفارش لغوشده قابل فعال‌سازی مجدد نیست. برای فروش مجدد، سفارش جدید ثبت کنید.'
        );
      }

      await d.commitTransaction();
      transactionStarted = false;
      return;
    }

    if (status === 'لغو شده') {
      const itemsResult = await d.query(
        `SELECT product_id AS productId, quantity
         FROM order_items
         WHERE order_id=?`,
        [id]
      );

      const items = (itemsResult.values || []) as {
        productId: number;
        quantity: number;
      }[];

      for (const item of items) {
        const quantity = Number(item.quantity || 0);
        const productId = Number(item.productId || 0);

        if (quantity <= 0 || productId <= 0) continue;

        await d.run(
          `UPDATE products
           SET stock = stock + ?, updated_at = CURRENT_TIMESTAMP
           WHERE id = ?`,
          [quantity, productId],
          false
        );
      }
    }

    await d.run(
      'UPDATE orders SET status=? WHERE id=?',
      [status, id],
      false
    );

    await d.commitTransaction();
    transactionStarted = false;

  } catch (error) {
    if (transactionStarted) {
      try {
        await d.rollbackTransaction();
      } catch {
        // حفظ خطای اصلی
      }
    }

    throw error;
  }
}

// محاسبه مانده حساب هر مشتری با درنظرگرفتن تسویه سفارش‌های لغوشده
export async function getCustomerBalances(): Promise<CustomerBalanceRecord[]> {
  const d = await initializeDatabase();

  const result = await d.query(`
    SELECT
      c.id AS customerId,
      c.name AS customerName,
      c.phone AS phone,
      COALESCE(o.totalOrders, 0) AS totalOrders,
      COALESCE(p.totalPaid, 0) AS totalPaid,
      COALESCE(o.totalOrders, 0) - COALESCE(p.totalPaid, 0) AS balance
    FROM customers c
    LEFT JOIN (
      SELECT customer_id, SUM(final_total) AS totalOrders
      FROM orders
      WHERE status != 'لغو شده'
      GROUP BY customer_id
    ) o ON o.customer_id = c.id
    LEFT JOIN (
      SELECT
        payments.customer_id,
        MAX(
          0,
          SUM(payments.amount) - COALESCE(settlements.totalSettled, 0)
        ) AS totalPaid
      FROM payments
      LEFT JOIN (
        SELECT customer_id, SUM(paid_amount) AS totalSettled
        FROM cancellation_settlements
        GROUP BY customer_id
      ) settlements
        ON settlements.customer_id = payments.customer_id
      GROUP BY payments.customer_id
    ) p ON p.customer_id = c.id
    ORDER BY balance DESC, c.name ASC
  `);

  return (result.values || []) as CustomerBalanceRecord[];
}

// دریافت فهرست پرداخت‌ها
export async function getPayments(): Promise<PaymentRecord[]> {
  const d = await initializeDatabase();

  const result = await d.query(`
    SELECT
      p.id,
      p.customer_id AS customerId,
      c.name AS customerName,
      p.amount,
      p.method,
      p.notes,
      p.created_at AS createdAt
    FROM payments p
    LEFT JOIN customers c ON c.id = p.customer_id
    ORDER BY p.id DESC
  `);

  return (result.values || []) as PaymentRecord[];
}

// ثبت پرداخت با کنترل مانده بدهی و کسر تسویه‌های قبلی
export async function addPayment(
  customerId: number,
  amount: number,
  method: string,
  notes: string
): Promise<void> {
  const d = await initializeDatabase();

  if (!Number.isInteger(customerId) || customerId <= 0) {
    throw new Error('مشتری معتبر نیست.');
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('مبلغ پرداخت باید بیشتر از صفر باشد.');
  }

  const allowedMethods = [
    'نقدی',
    'کارت‌به‌کارت',
    'کارت‌خوان',
    'واریز بانکی',
    'سایر'
  ];

  if (!allowedMethods.includes(method)) {
    throw new Error('روش پرداخت معتبر نیست.');
  }

  let transactionStarted = false;

  try {
    await d.beginTransaction();
    transactionStarted = true;

    const customer = await d.query(
      'SELECT id FROM customers WHERE id = ?',
      [customerId]
    );

    if (!customer.values?.length) {
      throw new Error('مشتری پیدا نشد.');
    }

    const balanceResult = await d.query(
      `SELECT
        COALESCE((
          SELECT SUM(final_total)
          FROM orders
          WHERE customer_id = ? AND status != 'لغو شده'
        ), 0) -
        MAX(
          0,
          COALESCE((
            SELECT SUM(amount)
            FROM payments
            WHERE customer_id = ?
          ), 0) -
          COALESCE((
            SELECT SUM(paid_amount)
            FROM cancellation_settlements
            WHERE customer_id = ?
          ), 0)
        ) AS balance`,
      [customerId, customerId, customerId]
    );

    const balance = Number(balanceResult.values?.[0]?.balance || 0);

    if (balance <= 0) {
      throw new Error('این مشتری بدهی پرداخت‌نشده ندارد.');
    }

    if (amount > balance) {
      throw new Error(
        `مبلغ پرداخت از مانده بدهی بیشتر است. مانده فعلی: ${Math.floor(balance)} تومان`
      );
    }

    await d.run(
      `INSERT INTO payments(customer_id,amount,method,notes)
       VALUES(?,?,?,?)`,
      [
        customerId,
        amount,
        method,
        notes.trim() || null
      ],
      false
    );

    await d.commitTransaction();
    transactionStarted = false;

  } catch (error) {
    if (transactionStarted) {
      try {
        await d.rollbackTransaction();
      } catch {
        // حفظ خطای اصلی
      }
    }

    throw error;
  }
}

// ================================
// مدیریت حساب‌ها
// ================================

export async function getAccounts(): Promise<AccountRecord[]> {
  const d = await initializeDatabase();

  const result = await d.query(`
    SELECT
      id,
      name,
      type,
      opening_balance AS openingBalance,
      notes
    FROM accounts
    ORDER BY id DESC
  `);

  return (result.values || []) as AccountRecord[];
}

export async function addAccount(
  name: string,
  type: string,
  openingBalance: number,
  notes: string
): Promise<void> {
  const d = await initializeDatabase();

  if (!name.trim()) {
    throw new Error('نام حساب را وارد کنید.');
  }

  if (!Number.isFinite(openingBalance)) {
    throw new Error('موجودی اولیه معتبر نیست.');
  }

  await d.run(
    `INSERT INTO accounts
     (name,type,opening_balance,notes)
     VALUES(?,?,?,?)`,
    [
      name.trim(),
      type.trim() || 'نقدی',
      openingBalance,
      notes.trim() || null
    ]
  );
}

export async function updateAccount(
  id: number,
  name: string,
  type: string,
  openingBalance: number,
  notes: string
): Promise<void> {
  const d = await initializeDatabase();

  if (!name.trim()) {
    throw new Error('نام حساب را وارد کنید.');
  }

  if (!Number.isFinite(openingBalance)) {
    throw new Error('موجودی اولیه معتبر نیست.');
  }

  await d.run(
    `UPDATE accounts
     SET name=?,type=?,opening_balance=?,notes=?
     WHERE id=?`,
    [
      name.trim(),
      type.trim() || 'نقدی',
      openingBalance,
      notes.trim() || null,
      id
    ]
  );
}

export async function deleteAccount(id: number): Promise<void> {
  const d = await initializeDatabase();

  const expenses = await d.query(
    'SELECT id FROM expenses WHERE account_id=? LIMIT 1',
    [id]
  );

  if (expenses.values?.length) {
    throw new Error('این حساب دارای هزینه ثبت‌شده است و فعلاً قابل حذف نیست.');
  }

  await d.run('DELETE FROM accounts WHERE id=?', [id]);
}

// ================================
// مدیریت هزینه‌ها
// ================================

export async function getExpenses(): Promise<ExpenseRecord[]> {
  const d = await initializeDatabase();

  const result = await d.query(`
    SELECT
      id,
      account_id AS accountId,
      title,
      category,
      amount,
      expense_date AS expenseDate,
      notes
    FROM expenses
    ORDER BY expense_date DESC, id DESC
  `);

  return (result.values || []) as ExpenseRecord[];
}

export async function addExpense(
  accountId: number | null,
  title: string,
  category: string,
  amount: number,
  expenseDate: string,
  notes: string
): Promise<void> {
  const d = await initializeDatabase();

  if (!title.trim()) {
    throw new Error('عنوان هزینه را وارد کنید.');
  }

  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error('مبلغ هزینه باید بیشتر از صفر باشد.');
  }

  if (accountId !== null) {
    if (!Number.isInteger(accountId) || accountId <= 0) {
      throw new Error('حساب انتخاب‌شده معتبر نیست.');
    }

    const account = await d.query(
      'SELECT id FROM accounts WHERE id=?',
      [accountId]
    );

    if (!account.values?.length) {
      throw new Error('حساب انتخاب‌شده پیدا نشد.');
    }
  }

  await d.run(
    `INSERT INTO expenses
     (account_id,title,category,amount,expense_date,notes)
     VALUES(?,?,?,?,?,?)`,
    [
      accountId,
      title.trim(),
      category.trim() || 'سایر',
      amount,
      expenseDate.trim() || new Date().toISOString().slice(0, 10),
      notes.trim() || null
    ]
  );
}

export async function deleteExpense(id: number): Promise<void> {
  const d = await initializeDatabase();

  await d.run('DELETE FROM expenses WHERE id=?', [id]);
}

export type CrmUserRecord = {
  id: string
  name: string
  role: 'expert' | 'manager'
  isActive: number
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('')
}

function hexToBytes(hex: string): Uint8Array {
  const bytes = new Uint8Array(hex.length / 2)

  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16)
  }

  return bytes
}

async function hashPin(
  pin: string,
  saltHex: string
): Promise<string> {
  const encoder = new TextEncoder()

  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(pin),
    'PBKDF2',
    false,
    ['deriveBits']
  )

  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: new Uint8Array(hexToBytes(saltHex)),
      iterations: 120000,
      hash: 'SHA-256'
    },
    key,
    256
  )

  return bytesToHex(new Uint8Array(bits))
}

export async function createCrmUser(
  id: string,
  name: string,
  role: 'expert' | 'manager',
  pin: string
): Promise<void> {
  const d = await initializeDatabase()

  if (!id.trim() || !name.trim()) {
    throw new Error('شناسه و نام کاربر را وارد کنید.')
  }

  if (!/^\d{4,8}$/.test(pin)) {
    throw new Error('PIN باید ۴ تا ۸ رقم باشد.')
  }

  const salt = bytesToHex(
    crypto.getRandomValues(new Uint8Array(16))
  )

  const pinHash = await hashPin(pin, salt)

  await d.run(
    `INSERT INTO crm_users
     (id, name, role, is_active, pin_salt, pin_hash)
     VALUES (?, ?, ?, 1, ?, ?)`,
    [id.trim(), name.trim(), role, salt, pinHash]
  )
}

export async function setCrmUserPin(
  userId: string,
  pin: string
): Promise<void> {
  const d = await initializeDatabase()

  if (!/^\d{4,8}$/.test(pin)) {
    throw new Error('PIN باید ۴ تا ۸ رقم باشد.')
  }

  const salt = bytesToHex(
    crypto.getRandomValues(new Uint8Array(16))
  )

  const pinHash = await hashPin(pin, salt)

  await d.run(
    `UPDATE crm_users
     SET pin_salt = ?, pin_hash = ?
     WHERE id = ? AND is_active = 1`,
    [salt, pinHash, userId]
  )
}

export async function verifyCrmUserPin(
  userId: string,
  pin: string
): Promise<CrmUserRecord | null> {
  const d = await initializeDatabase()

  const result = await d.query(
    `SELECT id, name, role, is_active, pin_salt, pin_hash
     FROM crm_users
     WHERE id = ? AND is_active = 1`,
    [userId]
  )

  const user = result.values?.[0]

  if (!user?.pin_salt || !user?.pin_hash) {
    return null
  }

  const enteredHash = await hashPin(
    pin,
    String(user.pin_salt)
  )

  if (enteredHash !== String(user.pin_hash)) {
    return null
  }

  return {
    id: String(user.id),
    name: String(user.name),
    role: user.role as 'expert' | 'manager',
    isActive: Number(user.is_active)
  }
}

export async function getCrmUsers(): Promise<CrmUserRecord[]> {
  const d = await initializeDatabase()

  const result = await d.query(
    `SELECT id, name, role, is_active AS isActive
     FROM crm_users
     WHERE is_active = 1
     ORDER BY name`
  )

  return (result.values || []) as CrmUserRecord[]
}

// ================================
// پشتیبان‌گیری و بازیابی دیتابیس
// ================================

export async function exportDatabaseBackup(): Promise<string> {
  const d = await initializeDatabase();
  const result = await d.exportToJson('full');

  if (!result.export) {
    throw new Error('تهیه نسخه پشتیبان ناموفق بود.');
  }

  return JSON.stringify(result.export);
}

export async function restoreDatabaseBackup(
  jsonString: string
): Promise<void> {
  let backup: any;

  try {
    backup = JSON.parse(jsonString);
  } catch {
    throw new Error('فایل پشتیبان معتبر نیست.');
  }

  const validation = await sqlite.isJsonValid(jsonString);

  if (!validation.result) {
    throw new Error('ساختار فایل پشتیبان معتبر نیست.');
  }

  backup.overwrite = true;

  await sqlite.closeConnection(DB_NAME, false);
  db = null;

  await sqlite.importFromJson(JSON.stringify(backup));

  await initializeDatabase();
}
