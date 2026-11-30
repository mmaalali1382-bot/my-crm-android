import { useEffect, useState } from 'react'
import {
  Receipt,
  Plus,
  Trash2,
  RefreshCw
} from 'lucide-react'

import {
  getExpenses,
  addExpense,
  deleteExpense,
  getAccounts,
  type ExpenseRecord,
  type AccountRecord
} from './db/database'

const money = (value: number) =>
  new Intl.NumberFormat('fa-IR').format(
    Math.round(value || 0)
  )

const today = () => {
  const date = new Date()

  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
  ].join('-')
}

const categories = [
  'تبلیغات',
  'ارسال و پست',
  'بسته‌بندی',
  'خرید ملزومات',
  'حقوق و دستمزد',
  'اجاره',
  'رفت‌وآمد',
  'کارمزد',
  'سایر'
]

export default function Expenses() {
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([])
  const [accounts, setAccounts] = useState<AccountRecord[]>([])

  const [title, setTitle] = useState('')
  const [category, setCategory] = useState('سایر')
  const [amount, setAmount] = useState('')
  const [expenseDate, setExpenseDate] = useState(today())
  const [accountId, setAccountId] = useState('')
  const [notes, setNotes] = useState('')

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function refresh() {
    try {
      setLoading(true)
      setError('')

      const [expenseRows, accountRows] = await Promise.all([
        getExpenses(),
        getAccounts()
      ])

      setExpenses(expenseRows)
      setAccounts(accountRows)
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'دریافت اطلاعات هزینه‌ها ناموفق بود.'
      )
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    refresh()
  }, [])

  const total = expenses.reduce(
    (sum, item) => sum + Number(item.amount || 0),
    0
  )

  async function saveExpense() {
    const numericAmount = Number(amount)

    if (!title.trim()) {
      setError('عنوان هزینه را وارد کن.')
      return
    }

    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('مبلغ هزینه باید بیشتر از صفر باشد.')
      return
    }

    try {
      setSaving(true)
      setError('')

      await addExpense(
        accountId ? Number(accountId) : null,
        title,
        category,
        numericAmount,
        expenseDate,
        notes
      )

      setTitle('')
      setCategory('سایر')
      setAmount('')
      setExpenseDate(today())
      setAccountId('')
      setNotes('')

      await refresh()
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'ثبت هزینه انجام نشد.'
      )
    } finally {
      setSaving(false)
    }
  }

  async function removeExpense(expense: ExpenseRecord) {
    const confirmed = window.confirm(
      `هزینه «${expense.title}» به مبلغ ${money(expense.amount)} تومان حذف شود؟`
    )

    if (!confirmed) return

    try {
      setError('')
      await deleteExpense(expense.id)
      await refresh()
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : 'حذف هزینه انجام نشد.'
      )
    }
  }

  return (
    <main>
      <div className="page-heading">
        <div>
          <div className="eyebrow">مدیریت مالی کسب‌وکار</div>
          <h2>هزینه‌ها</h2>
        </div>

        <button
          className="icon-btn"
          onClick={refresh}
          disabled={loading}
          aria-label="به‌روزرسانی هزینه‌ها"
        >
          <RefreshCw size={19} />
        </button>
      </div>

      {error && (
        <div
          role="alert"
          style={{
            color: '#b33b48',
            background: '#fff0f1',
            borderRadius: 12,
            padding: 12,
            marginBottom: 12,
            fontSize: 13
          }}
        >
          {error}
        </div>
      )}

      <section
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border, #e7eaf0)',
          borderRadius: 15,
          padding: 16,
          marginBottom: 16
        }}
      >
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: 9
        }}>
          <Receipt size={21} />
          <b>مجموع هزینه‌های ثبت‌شده</b>
        </div>

        <strong style={{
          display: 'block',
          fontSize: 24,
          marginTop: 12
        }}>
          {money(total)} تومان
        </strong>

        <small style={{
          display: 'block',
          color: 'var(--muted, #667085)',
          marginTop: 6
        }}>
          {money(expenses.length)} مورد هزینه
        </small>
      </section>

      <section
        style={{
          background: 'var(--card-bg, #fff)',
          border: '1px solid var(--border, #e7eaf0)',
          borderRadius: 15,
          padding: 16,
          marginBottom: 18
        }}
      >
        <h3 style={{ marginTop: 0 }}>ثبت هزینه جدید</h3>

        <label>
          عنوان هزینه
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="مثلاً هزینه تبلیغات اینستاگرام"
          />
        </label>

        <label>
          دسته‌بندی
          <select
            value={category}
            onChange={e => setCategory(e.target.value)}
            style={{
              width: '100%',
              padding: 12,
              border: '1px solid #dce2ec',
              borderRadius: 10,
              background: 'var(--card-bg, #fff)',
              color: 'inherit',
              font: 'inherit'
            }}
          >
            {categories.map(item => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        <label>
          مبلغ هزینه (تومان)
          <input
            type="number"
            min="1"
            inputMode="numeric"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            placeholder="مبلغ را به تومان وارد کن"
          />
        </label>

        <label>
          تاریخ هزینه
          <input
            type="date"
            value={expenseDate}
            onChange={e => setExpenseDate(e.target.value)}
          />
        </label>

        <label>
          حساب پرداخت (اختیاری)
          <select
            value={accountId}
            onChange={e => setAccountId(e.target.value)}
            style={{
              width: '100%',
              padding: 12,
              border: '1px solid #dce2ec',
              borderRadius: 10,
              background: 'var(--card-bg, #fff)',
              color: 'inherit',
              font: 'inherit'
            }}
          >
            <option value="">بدون انتخاب حساب</option>
            {accounts.map(account => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        </label>

        <label>
          توضیحات (اختیاری)
          <textarea
            rows={3}
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="توضیحات هزینه..."
          />
        </label>

        <button
          className="primary full"
          onClick={saveExpense}
          disabled={saving || !title.trim() || !amount}
        >
          <Plus size={18} />
          {saving ? 'در حال ثبت...' : 'ثبت هزینه'}
        </button>
      </section>

      <div className="section-title">
        <h3>فهرست هزینه‌ها</h3>
        <span>{money(expenses.length)} مورد</span>
      </div>

      {loading ? (
        <p className="empty">در حال دریافت هزینه‌ها...</p>
      ) : expenses.length === 0 ? (
        <div className="empty-card">
          <Receipt />
          <b>هنوز هزینه‌ای ثبت نشده</b>
          <p>هزینه‌های کسب‌وکار را از فرم بالا ثبت کن.</p>
        </div>
      ) : (
        expenses.map(expense => (
          <article
            key={expense.id}
            style={{
              background: 'var(--card-bg, #fff)',
              border: '1px solid var(--border, #e7eaf0)',
              borderRadius: 14,
              padding: 14,
              marginBottom: 10
            }}
          >
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 10
            }}>
              <div style={{ minWidth: 0 }}>
                <b>{expense.title}</b>

                <small style={{
                  display: 'block',
                  color: 'var(--muted, #667085)',
                  marginTop: 5
                }}>
                  {expense.category} · {expense.expenseDate}
                </small>
              </div>

              <button
                className="icon-btn"
                aria-label="حذف هزینه"
                title="حذف هزینه"
                onClick={() => removeExpense(expense)}
                style={{
                  color: '#b33b48',
                  background: '#fff0f1',
                  borderColor: '#f3d2d5',
                  flexShrink: 0
                }}
              >
                <Trash2 size={18} />
              </button>
            </div>

            <strong style={{
              display: 'block',
              marginTop: 12,
              color: '#b33b48',
              fontSize: 17
            }}>
              {money(expense.amount)} تومان
            </strong>

            {expense.notes && (
              <p style={{
                fontSize: 12,
                color: 'var(--muted, #667085)',
                lineHeight: 1.8,
                marginBottom: 0
              }}>
                {expense.notes}
              </p>
            )}
          </article>
        ))
      )}
    </main>
  )
}
