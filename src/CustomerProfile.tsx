
import { useEffect, useState } from 'react'
import {
  getOrders,
  getPayments,
  getCustomerBalances,
  initializeDatabase,
  type OrderRecord,
  type PaymentRecord,
  type CustomerBalanceRecord
} from './db/database'
import {
  getCustomerDetails,
  type CustomerDetails
} from './db/customerDetails'

type Customer = {
  id: number
  name: string
  mobile: string
  company: string
  stage: string
  notes: string
}

type FollowUp = {
  id: number
  topic: string
  dueDate: string
  status: string
}

type Props = {
  customer: Customer
  onBack: () => void
  onEdit: (customer: Customer) => void
}

const money = (value: number) =>
  new Intl.NumberFormat('fa-IR').format(value)

export default function CustomerProfile({
  customer,
  onBack,
  onEdit
}: Props) {
  const [details, setDetails] =
    useState<CustomerDetails | null>(null)

  const [orders, setOrders] =
    useState<OrderRecord[]>([])

  const [payments, setPayments] =
    useState<PaymentRecord[]>([])

  const [followUps, setFollowUps] =
    useState<FollowUp[]>([])

  const [balance, setBalance] =
    useState<CustomerBalanceRecord | null>(null)

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true

    async function loadProfile() {
      try {
        setLoading(true)
        setError('')

        const [
          customerDetails,
          allOrders,
          allPayments,
          allBalances
        ] = await Promise.all([
          getCustomerDetails(customer.id),
          getOrders(),
          getPayments(),
          getCustomerBalances()
        ])

        const db = await initializeDatabase()

        const tableResult = await db.query(
          `SELECT name FROM sqlite_master
           WHERE type = 'table' AND name = 'follow_ups'`
        )

        let customerFollowUps: FollowUp[] = []

        if (tableResult.values?.length) {
          const result = await db.query(
            `SELECT
              id,
              topic,
              due_date AS dueDate,
              status
             FROM follow_ups
             WHERE customer_id = ?
             ORDER BY due_date DESC, id DESC`,
            [customer.id]
          )

          customerFollowUps =
            (result.values || []) as FollowUp[]
        }

        if (!active) return

        setDetails(customerDetails)

        setOrders(
          allOrders.filter(
            order => order.customerId === customer.id
          )
        )

        setPayments(
          allPayments.filter(
            payment => payment.customerId === customer.id
          )
        )

        setBalance(
          allBalances.find(
            item => item.customerId === customer.id
          ) || null
        )

        setFollowUps(customerFollowUps)
      } catch (err) {
        console.error(err)

        if (active) {
          setError('دریافت پرونده‌ی مشتری انجام نشد.')
        }
      } finally {
        if (active) setLoading(false)
      }
    }

    loadProfile()

    return () => {
      active = false
    }
  }, [customer.id])

  function dateLabel(value: string) {
    if (!value) return 'ثبت نشده'

    const date = new Date(value.replace(' ', 'T'))

    if (Number.isNaN(date.getTime())) return value

    return date.toLocaleDateString('fa-IR')
  }

  return (
    <main
      style={{
        padding: 16,
        paddingBottom: 90,
        direction: 'rtl'
      }}
    >
      <button
        onClick={onBack}
        style={{
          border: 0,
          background: 'transparent',
          color: '#17345f',
          padding: '8px 0',
          fontWeight: 600
        }}
      >
        ← بازگشت به مشتریان
      </button>

      <section
        style={{
          background: '#fff',
          border: '1px solid #e5eaf2',
          borderRadius: 14,
          padding: 16,
          marginBottom: 16
        }}
      >
        <h2 style={{ marginTop: 0 }}>
          {customer.name}
        </h2>

        <p>{customer.mobile}</p>

        {customer.company && (
          <p>شرکت: {customer.company}</p>
        )}

        <p>وضعیت: {customer.stage}</p>

        <button
          onClick={() => onEdit(customer)}
          style={{
            border: 0,
            borderRadius: 9,
            padding: '10px 16px',
            background: '#17345f',
            color: '#fff'
          }}
        >
          ویرایش اطلاعات مشتری
        </button>
      </section>

      {loading && (
        <p>در حال دریافت پرونده‌ی مشتری...</p>
      )}

      {error && (
        <p style={{ color: '#b42318' }}>
          {error}
        </p>
      )}

      {!loading && !error && (
        <>
          <section
            style={{
              display: 'grid',
              gridTemplateColumns:
                'repeat(2, minmax(0, 1fr))',
              gap: 10,
              marginBottom: 16
            }}
          >
            {[
              {
                title: 'مجموع خرید',
                value: balance?.totalOrders || 0
              },
              {
                title: 'مجموع پرداخت',
                value: balance?.totalPaid || 0
              },
              {
                title: 'مانده بدهی',
                value: balance?.balance || 0
              },
              {
                title: 'تعداد سفارش',
                value: orders.filter(
                  order => order.status !== 'لغو شده'
                ).length
              }
            ].map(item => (
              <article
                key={item.title}
                style={{
                  background: '#fff',
                  border: '1px solid #e5eaf2',
                  borderRadius: 12,
                  padding: 12,
                  minWidth: 0
                }}
              >
                <small>{item.title}</small>

                <strong
                  style={{
                    display: 'block',
                    marginTop: 8,
                    fontSize: 18,
                    overflowWrap: 'anywhere'
                  }}
                >
                  {money(item.value)}
                </strong>

                {item.title !== 'تعداد سفارش' && (
                  <small>تومان</small>
                )}
              </article>
            ))}
          </section>

          <section
            style={{
              background: '#fff',
              border: '1px solid #e5eaf2',
              borderRadius: 14,
              padding: 15,
              marginBottom: 16
            }}
          >
            <h3>اطلاعات تکمیلی</h3>

            <p>نوع مشتری: {details?.customerType || 'عادی'}</p>
            <p>شهر: {details?.city || 'ثبت نشده'}</p>
            <p>آدرس: {details?.address || 'ثبت نشده'}</p>
            <p>شغل: {details?.job || 'ثبت نشده'}</p>
            <p>منبع آشنایی: {details?.leadSource || 'ثبت نشده'}</p>
            <p>روش ارتباط: {details?.preferredContact || 'ثبت نشده'}</p>
            <p>اولویت: {details?.priority || 'متوسط'}</p>
            <p>تاریخ پیگیری بعدی: {dateLabel(details?.followUpDate || '')}</p>
            <p>یادداشت: {customer.notes || 'ثبت نشده'}</p>
          </section>

          <section
            style={{
              background: '#fff',
              border: '1px solid #e5eaf2',
              borderRadius: 14,
              padding: 15,
              marginBottom: 16
            }}
          >
            <h3>سفارش‌های مشتری</h3>

            {!orders.length && (
              <p>هنوز سفارشی ثبت نشده است.</p>
            )}

            {orders.map(order => (
              <article
                key={order.id}
                style={{
                  borderTop: '1px solid #e5eaf2',
                  padding: '12px 0'
                }}
              >
                <b>سفارش #{money(order.id)}</b>

                <p>
                  تاریخ: {dateLabel(order.createdAt)}
                </p>

                <p>
                  وضعیت: {order.status}
                </p>

                <p>
                  مبلغ نهایی: {money(order.finalTotal)} تومان
                </p>

                {order.items.map(item => (
                  <small
                    key={item.id}
                    style={{
                      display: 'block',
                      margin: '5px 0'
                    }}
                  >
                    {item.productName} × {money(item.quantity)}
                  </small>
                ))}
              </article>
            ))}
          </section>

          <section
            style={{
              background: '#fff',
              border: '1px solid #e5eaf2',
              borderRadius: 14,
              padding: 15,
              marginBottom: 16
            }}
          >
            <h3>پرداخت‌های مشتری</h3>

            {!payments.length && (
              <p>هنوز پرداختی ثبت نشده است.</p>
            )}

            {payments.map(payment => (
              <article
                key={payment.id}
                style={{
                  borderTop: '1px solid #e5eaf2',
                  padding: '12px 0'
                }}
              >
                <b>{money(payment.amount)} تومان</b>

                <p>روش: {payment.method}</p>

                <p>
                  تاریخ: {dateLabel(payment.createdAt)}
                </p>

                {payment.notes && (
                  <small>{payment.notes}</small>
                )}
              </article>
            ))}
          </section>

          <section
            style={{
              background: '#fff',
              border: '1px solid #e5eaf2',
              borderRadius: 14,
              padding: 15
            }}
          >
            <h3>سوابق پیگیری</h3>

            {!followUps.length && (
              <p>هنوز پیگیری‌ای ثبت نشده است.</p>
            )}

            {followUps.map(item => (
              <article
                key={item.id}
                style={{
                  borderTop: '1px solid #e5eaf2',
                  padding: '12px 0'
                }}
              >
                <b>{item.topic}</b>

                <p>
                  تاریخ: {dateLabel(item.dueDate)}
                </p>

                <small>
                  وضعیت: {item.status === 'done'
                    ? 'انجام‌شده'
                    : 'باز'}
                </small>
              </article>
            ))}
          </section>
        </>
      )}
    </main>
  )
}
