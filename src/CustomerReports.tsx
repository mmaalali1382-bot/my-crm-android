
import { useEffect, useMemo, useState } from 'react'
import {
  getCustomerBalances,
  type CustomerBalanceRecord,
  type OrderRecord
} from './db/database'

type Customer = {
  id: number
  name: string
  mobile: string
  company: string
  stage: string
  notes: string
}

type Props = {
  customers: Customer[]
  orders: OrderRecord[]
}

type CustomerSales = {
  customerId: number
  customerName: string
  totalSales: number
  orderCount: number
  lastPurchase: Date | null
}

const money = (value: number) =>
  new Intl.NumberFormat('fa-IR').format(value)

function parseDate(value: string): Date | null {
  if (!value) return null

  const normalized = value.includes('T')
    ? value
    : value.replace(' ', 'T')

  const date = new Date(normalized)

  return Number.isNaN(date.getTime()) ? null : date
}

function dateLabel(value: Date | null): string {
  if (!value) return 'خریدی ثبت نشده'

  return value.toLocaleDateString('fa-IR')
}

export default function CustomerReports({
  customers,
  orders
}: Props) {
  const [report, setReport] = useState('top')
  const [inactiveDays, setInactiveDays] = useState(30)
  const [balances, setBalances] = useState<CustomerBalanceRecord[]>([])
  const [loadingBalances, setLoadingBalances] = useState(false)
  const [error, setError] = useState('')

  async function loadBalances() {
    try {
      setLoadingBalances(true)
      setError('')

      const result = await getCustomerBalances()
      setBalances(result)
    } catch (err) {
      console.error(err)
      setError('دریافت گزارش بدهی مشتریان انجام نشد.')
    } finally {
      setLoadingBalances(false)
    }
  }

  useEffect(() => {
    loadBalances()
  }, [])

  const customerSales = useMemo(() => {
    const map = new Map<number, CustomerSales>()

    customers.forEach(customer => {
      map.set(customer.id, {
        customerId: customer.id,
        customerName: customer.name,
        totalSales: 0,
        orderCount: 0,
        lastPurchase: null
      })
    })

    orders
      .filter(order => order.status !== 'لغو شده')
      .forEach(order => {
        const item = map.get(order.customerId)
        if (!item) return

        item.totalSales += Number(order.finalTotal || 0)
        item.orderCount += 1

        const orderDate = parseDate(order.createdAt)

        if (
          orderDate &&
          (!item.lastPurchase ||
            orderDate.getTime() > item.lastPurchase.getTime())
        ) {
          item.lastPurchase = orderDate
        }
      })

    return Array.from(map.values())
  }, [customers, orders])

  const topCustomers = useMemo(() =>
    [...customerSales]
      .filter(customer => customer.orderCount > 0)
      .sort((a, b) => b.totalSales - a.totalSales)
      .slice(0, 10),
    [customerSales]
  )

  const inactiveCustomers = useMemo(() => {
    const now = new Date()
    const threshold = inactiveDays * 24 * 60 * 60 * 1000

    return customerSales
      .filter(customer => {
        if (!customer.lastPurchase) return true

        return now.getTime() - customer.lastPurchase.getTime()
          >= threshold
      })
      .sort((a, b) => {
        if (!a.lastPurchase) return -1
        if (!b.lastPurchase) return 1

        return a.lastPurchase.getTime() - b.lastPurchase.getTime()
      })
  }, [customerSales, inactiveDays])

  const debtCustomers = useMemo(() =>
    balances
      .map(item => ({
        ...item,
        balance: Number(item.balance || 0)
      }))
      .filter(item => item.balance > 0)
      .sort((a, b) => b.balance - a.balance),
    [balances]
  )

  const totalDebt = debtCustomers.reduce(
    (sum, customer) => sum + customer.balance,
    0
  )

  const totalInactive = inactiveCustomers.length

  return (
    <main style={{ padding: 16, paddingBottom: 28 }}>
      <div className="section-title">
        <h3>گزارش‌های مشتریان</h3>
        <button
          className="icon-btn"
          onClick={loadBalances}
          disabled={loadingBalances}
          title="به‌روزرسانی گزارش"
        >
          {loadingBalances ? '...' : '↻'}
        </button>
      </div>

      {error && (
        <p style={{ color: '#b42332' }} role="alert">
          {error}
        </p>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
          gap: 10,
          marginBottom: 16
        }}
      >
        <article
  className="stats-card"
  style={{
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'center',
    gap: 8,
    minWidth: 0,
    padding: 14,
    textAlign: 'right',
    direction: 'rtl',
    boxSizing: 'border-box'
  }}
>
  <small>کل مشتریان</small>
  <strong style={{ fontSize: 22, lineHeight: 1.5 }}>
    {money(customers.length)}
  </strong>
</article>

<article
  className="stats-card"
  style={{
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'center',
    gap: 8,
    minWidth: 0,
    padding: 14,
    textAlign: 'right',
    direction: 'rtl',
    boxSizing: 'border-box'
  }}
>
  <small>مشتریان بدهکار</small>
  <strong style={{ fontSize: 22, lineHeight: 1.5 }}>
    {money(debtCustomers.length)}
  </strong>
</article>

{topCustomers.map((customer, index) => (
  <article
    className="customer"
    key={customer.customerId}
    style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'stretch',
      gap: 10,
      padding: 16,
      marginBottom: 12,
      width: '100%',
      minWidth: 0,
      boxSizing: 'border-box',
      direction: 'rtl',
      textAlign: 'right'
    }}
  >
    <b style={{ display: 'block', lineHeight: 1.8 }}>
      {money(index + 1)}. {customer.customerName}
    </b>

    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        minWidth: 0
      }}
    >
      <small>مبلغ خرید</small>
      <strong
        style={{
          fontSize: 20,
          lineHeight: 1.8,
          overflowWrap: 'anywhere'
        }}
      >
        {money(customer.totalSales)} تومان
      </strong>
    </div>

    <small>
      تعداد سفارش: {money(customer.orderCount)}
    </small>

    <small>
      آخرین خرید: {dateLabel(customer.lastPurchase)}
    </small>
  </article>
))}
       
<article
  className="stats-card"
  style={{
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    justifyContent: 'center',
    gap: 8,
    minWidth: 0,
    padding: 14,
    textAlign: 'right',
    direction: 'rtl',
    boxSizing: 'border-box'
  }}
>
  <small>غیرفعال‌ها</small>
  <strong style={{ fontSize: 22, lineHeight: 1.5 }}>
    {money(totalInactive)}
  </strong>
  <small>با فیلتر انتخاب‌شده</small>
</article>
      </div>

      <div className="customer-filters">
        <label>
          نوع گزارش
          <select
            value={report}
            onChange={event => setReport(event.target.value)}
          >
            <option value="top">مشتریان برتر</option>
            <option value="inactive">مشتریان غیرفعال</option>
            <option value="debt">بدهی مشتریان</option>
          </select>
        </label>
      </div>

      {report === 'top' && (
        <section>
          <h3>۱۰ مشتری برتر</h3>

          {topCustomers.map((customer, index) => (
            <article
              className="customer"
              key={customer.customerId}
              style={{ padding: 14, marginBottom: 10 }}
            >
              <b>
                {money(index + 1)}. {customer.customerName}
              </b>

              <p>
                مبلغ خرید:
                {' '}
                <strong>{money(customer.totalSales)}</strong>
                {' تومان'}
              </p>

              <small>
                تعداد سفارش: {money(customer.orderCount)}
              </small>

              <p>
                <small>
                  آخرین خرید: {dateLabel(customer.lastPurchase)}
                </small>
              </p>
            </article>
          ))}

          {!topCustomers.length && (
            <p className="empty">
              هنوز سفارش فعالی برای مشتریان ثبت نشده است.
            </p>
          )}
        </section>
      )}

      {report === 'inactive' && (
        <section>
          <h3>مشتریان غیرفعال</h3>

          <label>
            مدت عدم خرید
            <select
              value={inactiveDays}
              onChange={event =>
                setInactiveDays(Number(event.target.value))
              }
            >
              <option value={30}>۳۰ روز</option>
              <option value={60}>۶۰ روز</option>
              <option value={90}>۹۰ روز</option>
            </select>
          </label>

          <p>
            تعداد مشتریان: {money(inactiveCustomers.length)}
          </p>

          {inactiveCustomers.map(customer => (
            <article
              className="customer"
              key={customer.customerId}
              style={{ padding: 14, marginBottom: 10 }}
            >
              <b>{customer.customerName}</b>

              <p>
                آخرین خرید:
                {' '}
                {dateLabel(customer.lastPurchase)}
              </p>

              <small>
                مجموع خرید: {money(customer.totalSales)} تومان
              </small>

              {!customer.lastPurchase && (
                <p>
                  <small>هنوز خریدی برای این مشتری ثبت نشده.</small>
                </p>
              )}
            </article>
          ))}

          {!inactiveCustomers.length && (
            <p className="empty">
              مشتری غیرفعالی با این بازه پیدا نشد.
            </p>
          )}
        </section>
      )}

      {report === 'debt' && (
        <section>
          <h3>مشتریان بدهکار</h3>

          <p>
            مجموع بدهی:
            {' '}
            <strong>{money(totalDebt)} تومان</strong>
          </p>

          {debtCustomers.map(customer => (
            <article
              className="customer"
              key={customer.customerId}
              style={{ padding: 14, marginBottom: 10 }}
            >
              <b>{customer.customerName}</b>

              <p>
                مانده بدهی:
                {' '}
                <strong>{money(customer.balance)} تومان</strong>
              </p>

              <small>
                مجموع سفارش‌ها: {money(Number(customer.totalOrders || 0))} تومان
              </small>

              <p>
                <small>
                  پرداختی: {money(Number(customer.totalPaid || 0))} تومان
                </small>
              </p>

              <small>{customer.phone}</small>
            </article>
          ))}

          {!debtCustomers.length && !loadingBalances && (
            <p className="empty">
              در حال حاضر مشتری بدهکاری وجود ندارد.
            </p>
          )}
        </section>
      )}
    </main>
  )
}
