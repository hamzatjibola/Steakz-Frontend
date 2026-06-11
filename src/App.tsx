import { FormEvent, useEffect, useState } from 'react';
import { API_URL, UserSession, apiFetch } from './api';

type AnyRow = Record<string, any>;

const sampleAccounts = [
  ['Admin', 'admin.steakz@gmail.com'],
  ['Headquarters Manager', 'headquarters.steakz@gmail.com'],
  ['Branch Manager', 'branchmanager.central@gmail.com'],
  ['Chef', 'chef.central@gmail.com'],
  ['Cashier', 'cashier.central@gmail.com'],
  ['Waiter', 'waiter.central@gmail.com'],
  ['Open Area', 'openarea.steakz@gmail.com'],
  ['Customer', 'customer.steakz@gmail.com']
];

function App() {
  const [session, setSession] = useState<UserSession | null>(() => {
    const saved = localStorage.getItem('steakz-session');
    return saved ? JSON.parse(saved) : null;
  });
  const [isRegistering, setIsRegistering] = useState(false);
  const [publicData, setPublicData] = useState<{ branches: AnyRow[]; menu: AnyRow[]; promotions: AnyRow[] }>({ branches: [], menu: [], promotions: [] });

  useEffect(() => {
    Promise.all([
      fetch(`${API_URL}/branches`).then(r => r.json()),
      fetch(`${API_URL}/menu`).then(r => r.json()),
      fetch(`${API_URL}/promotions`).then(r => r.json())
    ]).then(([branches, menu, promotions]) => setPublicData({ branches, menu, promotions })).catch(console.error);
  }, []);

  function onLogin(s: UserSession) {
    setSession(s);
    setIsRegistering(false);
  }

  function onLogout() {
    localStorage.removeItem('steakz-session');
    setSession(null);
    setIsRegistering(false);
  }

  return (
    <div>
      <header className="topbar">
        <div>
          <h1>Steakz MIS</h1>
          <p>Role-based restaurant management information system</p>
        </div>
        {session && <button onClick={onLogout}>Logout</button>}
      </header>

      <main className="container">
        {!session ? (
          isRegistering
            ? <Register onRegister={onLogin} onBack={() => setIsRegistering(false)} />
            : <Login onLogin={onLogin} onRegister={() => setIsRegistering(true)} />
        ) : session.user.role === 'CUSTOMER' ? (
          <CustomerOrderPanel session={session} branches={publicData.branches} menu={publicData.menu} />
        ) : (
          <Dashboard session={session} />
        )}
        <PublicArea publicData={publicData} />
      </main>
    </div>
  );
}

function Login({ onLogin, onRegister }: { onLogin: (session: UserSession) => void; onRegister: () => void }) {
  const [email, setEmail] = useState('admin.steakz@gmail.com');
  const [password, setPassword] = useState('Pass@1122');
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const result = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      }).then(r => r.json().then(data => ({ ok: r.ok, data })));
      if (!result.ok) throw new Error(result.data.message || 'Login failed');
      localStorage.setItem('steakz-session', JSON.stringify(result.data));
      onLogin(result.data);
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <section className="card login-card">
      <h2>Login</h2>
      <p>Use any seeded account. All sample users end with <strong>@gmail.com</strong>.</p>
      <form onSubmit={submit} className="form-grid">
        <label>Email<input value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} /></label>
        <button>Login</button>
      </form>
      {error && <p className="error">{error}</p>}
      <div className="accounts">
        {sampleAccounts.map(([role, account]) => <button key={account} onClick={() => setEmail(account)}>{role}: {account}</button>)}
      </div>
      <p style={{ marginTop: '18px' }}>
        New customer? <button onClick={onRegister} style={{ background: '#15803d' }}>Register here</button>
      </p>
    </section>
  );
}

function Register({ onRegister, onBack }: { onRegister: (session: UserSession) => void; onBack: () => void }) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    try {
      const result = await fetch(`${API_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName, email, password })
      }).then(r => r.json().then(data => ({ ok: r.ok, data })));
      if (!result.ok) throw new Error(result.data.message || 'Registration failed');
      localStorage.setItem('steakz-session', JSON.stringify(result.data));
      onRegister(result.data);
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <section className="card login-card">
      <h2>Register as Customer</h2>
      <p>Create a free account to browse menus and place orders.</p>
      <form onSubmit={submit} style={{ display: 'grid', gap: '14px', maxWidth: '420px' }}>
        <label>Full Name<input value={fullName} onChange={e => setFullName(e.target.value)} required /></label>
        <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
        <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required /></label>
        <button style={{ background: '#15803d' }}>Create Account</button>
      </form>
      {error && <p className="error">{error}</p>}
      <p style={{ marginTop: '14px' }}>
        <button onClick={onBack} style={{ background: '#334155' }}>Back to Login</button>
      </p>
    </section>
  );
}

function CustomerOrderPanel({ session, branches, menu }: { session: UserSession; branches: AnyRow[]; menu: AnyRow[] }) {
  const [selectedBranchId, setSelectedBranchId] = useState<number | null>(null);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [notes, setNotes] = useState('');
  const [myOrders, setMyOrders] = useState<AnyRow[]>([]);
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState('');

  const branchMenu = menu.filter(item => item.branchId === selectedBranchId);

  useEffect(() => { loadOrders(); }, []);

  async function loadOrders() {
    try {
      const data = await apiFetch('/orders');
      setMyOrders(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setMessage(err.message);
    }
  }

  function addToCart(itemId: number) {
    setCart(prev => ({ ...prev, [itemId]: (prev[itemId] || 0) + 1 }));
  }

  function removeFromCart(itemId: number) {
    setCart(prev => {
      const qty = (prev[itemId] || 0) - 1;
      if (qty <= 0) {
        const next = { ...prev };
        delete next[itemId];
        return next;
      }
      return { ...prev, [itemId]: qty };
    });
  }

  const cartTotal = Object.entries(cart).reduce((sum, [id, qty]) => {
    const item = menu.find(m => m.id === Number(id));
    return sum + (item ? Number(item.price) * qty : 0);
  }, 0);

  async function placeOrder() {
    if (!selectedBranchId) return setMessage('Please select a branch first.');
    if (Object.keys(cart).length === 0) return setMessage('Your cart is empty.');
    setMessage('');
    setSuccess('');
    try {
      await apiFetch('/orders', {
        method: 'POST',
        body: JSON.stringify({
          branchId: selectedBranchId,
          notes: notes || undefined,
          items: Object.entries(cart).map(([menuItemId, quantity]) => ({ menuItemId: Number(menuItemId), quantity }))
        })
      });
      setCart({});
      setNotes('');
      setSuccess('Order placed successfully! The waiter will send it to the kitchen shortly.');
      await loadOrders();
    } catch (err: any) {
      setMessage(err.message);
    }
  }

  return (
    <section className="card">
      <h2>Customer Dashboard</h2>
      <p>Welcome, <strong>{session.user.fullName}</strong> — place an order from any branch below.</p>

      <h3>Place an Order</h3>
      <label style={{ maxWidth: '420px', display: 'grid', gap: '6px', fontWeight: 700 }}>
        Select Branch
        <select
          value={selectedBranchId ?? ''}
          onChange={e => { setSelectedBranchId(Number(e.target.value)); setCart({}); }}
          style={{ border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px', font: 'inherit' }}
        >
          <option value="">— Choose a branch —</option>
          {branches.map(b => <option key={b.id} value={b.id}>{b.name} — {b.city}</option>)}
        </select>
      </label>

      {selectedBranchId && branchMenu.length > 0 && (
        <div className="menu-grid">
          {branchMenu.map(item => (
            <div key={item.id} className="menu-item">
              <strong>{item.name}</strong>
              <span className="menu-price">£{Number(item.price).toFixed(2)}</span>
              <small>{item.category}</small>
              <div className="qty-controls">
                <button onClick={() => removeFromCart(item.id)}>−</button>
                <span>{cart[item.id] || 0}</span>
                <button onClick={() => addToCart(item.id)}>+</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {Object.keys(cart).length > 0 && (
        <div className="cart-summary">
          <h4>Cart Total: £{cartTotal.toFixed(2)}</h4>
          <label style={{ display: 'grid', gap: '6px', fontWeight: 700, maxWidth: '420px', marginBottom: '12px' }}>
            Notes (optional)
            <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="e.g. no onions, allergies…" />
          </label>
          <button style={{ background: '#15803d' }} onClick={placeOrder}>Place Order</button>
        </div>
      )}

      {success && <p className="success">{success}</p>}
      {message && <p className="error">{message}</p>}

      <h3 style={{ marginTop: '28px' }}>My Orders</h3>
      <button onClick={loadOrders} style={{ background: '#334155', marginBottom: '12px' }}>Refresh Orders</button>
      {myOrders.length === 0 ? (
        <p className="muted">No orders yet. Place one above!</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Order #</th><th>Branch</th><th>Status</th><th>Total</th><th>Items</th><th>Notes</th></tr>
            </thead>
            <tbody>
              {myOrders.map(order => (
                <tr key={order.id}>
                  <td>{order.orderNumber}</td>
                  <td>{order.branch?.name ?? ''}</td>
                  <td><span className={`status-badge status-${order.status?.toLowerCase()}`}>{order.status}</span></td>
                  <td>£{Number(order.total).toFixed(2)}</td>
                  <td>{Array.isArray(order.items) ? order.items.map((i: AnyRow) => `${i.quantity}× ${i.menuItem?.name}`).join(', ') : ''}</td>
                  <td>{order.notes ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

function PublicArea({ publicData }: { publicData: { branches: AnyRow[]; menu: AnyRow[]; promotions: AnyRow[] } }) {
  return (
    <section className="grid-three">
      <div className="card">
        <h3>Open Area: Branches</h3>
        {publicData.branches.slice(0, 7).map(branch => <p key={branch.id}><strong>{branch.name}</strong><br />{branch.city} | {branch.phone}</p>)}
      </div>
      <div className="card">
        <h3>Open Area: Menu</h3>
        {publicData.menu.slice(0, 8).map(item => <p key={item.id}><strong>{item.name}</strong> — £{item.price}<br /><small>{item.branch?.name}</small></p>)}
      </div>
      <div className="card">
        <h3>Open Area: Promotions</h3>
        {publicData.promotions.map(promo => <p key={promo.id}><strong>{promo.title}</strong><br />{promo.description}</p>)}
      </div>
    </section>
  );
}

function StaffOrderPanel({ session, onClose, onOrderPlaced }: {
  session: UserSession;
  onClose: () => void;
  onOrderPlaced: () => void;
}) {
  const [menu, setMenu] = useState<AnyRow[]>([]);
  const [tables, setTables] = useState<AnyRow[]>([]);
  const [cart, setCart] = useState<Record<number, number>>({});
  const [selectedTable, setSelectedTable] = useState<number | ''>('');
  const [notes, setNotes] = useState('');
  const [message, setMessage] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    apiFetch('/menu').then(d => setMenu(Array.isArray(d) ? d : [])).catch(() => {});
    apiFetch('/tables').then(d => setTables(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  function addToCart(id: number) {
    setCart(p => ({ ...p, [id]: (p[id] || 0) + 1 }));
  }

  function removeFromCart(id: number) {
    setCart(p => {
      const qty = (p[id] || 0) - 1;
      if (qty <= 0) { const n = { ...p }; delete n[id]; return n; }
      return { ...p, [id]: qty };
    });
  }

  const cartTotal = Object.entries(cart).reduce((sum, [id, qty]) => {
    const item = menu.find(m => m.id === Number(id));
    return sum + (item ? Number(item.price) * qty : 0);
  }, 0);

  async function placeOrder() {
    if (Object.keys(cart).length === 0) return setMessage('Cart is empty.');
    setMessage(''); setSuccess('');
    try {
      await apiFetch('/orders', {
        method: 'POST',
        body: JSON.stringify({
          branchId: session.user.branchId,
          tableId: selectedTable || undefined,
          notes: notes || undefined,
          items: Object.entries(cart).map(([menuItemId, quantity]) => ({
            menuItemId: Number(menuItemId),
            quantity
          }))
        })
      });
      setCart({});
      setNotes('');
      setSelectedTable('');
      setSuccess('Order placed! It will appear in the orders list shortly.');
      setTimeout(onOrderPlaced, 1200);
    } catch (err: any) { setMessage(err.message); }
  }

  return (
    <div style={{ border: '2px solid #0ea5e9', borderRadius: '14px', padding: '20px', marginTop: '20px', background: '#f0f9ff' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
        <h3 style={{ margin: 0 }}>New Order for Customer</h3>
        <button onClick={onClose} style={{ background: '#64748b' }}>Cancel</button>
      </div>

      <label style={{ display: 'grid', gap: '6px', maxWidth: '320px', marginBottom: '14px', fontWeight: 700 }}>
        Table (optional)
        <select value={selectedTable} onChange={e => setSelectedTable(e.target.value ? Number(e.target.value) : '')}
          style={{ border: '1px solid #cbd5e1', borderRadius: '10px', padding: '10px', font: 'inherit', background: '#fff' }}>
          <option value="">— No specific table —</option>
          {tables.map(t => (
            <option key={t.id} value={t.id}>Table {t.tableNumber} — capacity {t.capacity} ({t.status})</option>
          ))}
        </select>
      </label>

      <div className="menu-grid">
        {menu.map(item => (
          <div key={item.id} className="menu-item">
            <strong>{item.name}</strong>
            <span className="menu-price">£{Number(item.price).toFixed(2)}</span>
            <small>{item.category}</small>
            <div className="qty-controls">
              <button onClick={() => removeFromCart(item.id)}>−</button>
              <span>{cart[item.id] || 0}</span>
              <button onClick={() => addToCart(item.id)}>+</button>
            </div>
          </div>
        ))}
      </div>

      {Object.keys(cart).length > 0 && (
        <div className="cart-summary">
          <h4>Cart Total: £{cartTotal.toFixed(2)}</h4>
          <label style={{ display: 'grid', gap: '6px', fontWeight: 700, maxWidth: '420px', marginBottom: '12px' }}>
            Notes (optional)
            <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="e.g. no onions, allergies..." />
          </label>
          <button style={{ background: '#15803d' }} onClick={placeOrder}>Place Order</button>
        </div>
      )}

      {success && <p className="success">{success}</p>}
      {message && <p className="error">{message}</p>}
    </div>
  );
}

function Dashboard({ session }: { session: UserSession }) {
  const [stats, setStats] = useState<AnyRow | null>(null);
  const [rows, setRows] = useState<AnyRow[]>([]);
  const [menuRows, setMenuRows] = useState<AnyRow[]>([]);
  const [message, setMessage] = useState('');
  const [pendingPaymentOrder, setPendingPaymentOrder] = useState<AnyRow | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'CASH' | 'CARD' | 'ONLINE'>('CASH');
  const [placingOrder, setPlacingOrder] = useState(false);
  const [creatingUser, setCreatingUser] = useState(false);
  const [editingUser, setEditingUser] = useState<AnyRow | null>(null);
  const role = session.user.role;
  const isOpsRole = role === 'CHEF' || role === 'WAITER' || role === 'CASHIER';
  const canPlaceOrder = role === 'WAITER' || role === 'CASHIER' || role === 'BRANCH_MANAGER' || role === 'ADMIN';
  const title = role.replace(/_/g, ' ');

  useEffect(() => {
    apiFetch('/dashboard/stats').then(setStats).catch(err => setMessage(err.message));
  }, []);

  // Auto-load and poll orders for kitchen/service roles
  useEffect(() => {
    if (!isOpsRole) return;
    fetchOrders();
    const interval = role === 'CASHIER' ? 15000 : 5000;
    const id = setInterval(fetchOrders, interval);
    return () => clearInterval(id);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function fetchOrders() {
    try {
      const data = await apiFetch('/orders');
      setRows(Array.isArray(data) ? data : []);
    } catch (err: any) { setMessage(err.message); }
  }

  async function load(path: string) {
    setMessage('');
    try {
      const data = await apiFetch(path);
      setRows(Array.isArray(data) ? data : [data]);
    } catch (err: any) { setMessage(err.message); }
  }

  async function loadBranchMenu() {
    try {
      const data = await apiFetch('/menu');
      setMenuRows(Array.isArray(data) ? data : []);
    } catch (err: any) { setMessage(err.message); }
  }

  async function updateStatus(order: AnyRow, status: string) {
    try {
      await apiFetch(`/orders/${order.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await fetchOrders();
    } catch (err: any) { setMessage(err.message); }
  }

  async function confirmPayment() {
    if (!pendingPaymentOrder) return;
    try {
      await apiFetch(`/receipts/${pendingPaymentOrder.id}`, { method: 'POST', body: JSON.stringify({ paymentMethod }) });
      setPendingPaymentOrder(null);
      await fetchOrders();
    } catch (err: any) { setMessage(err.message); }
  }

  async function generateReceipt(order: AnyRow) {
    try {
      await apiFetch(`/receipts/${order.id}`, { method: 'POST', body: JSON.stringify({ paymentMethod: 'CARD' }) });
      await load('/receipts');
    } catch (err: any) { setMessage(err.message); }
  }

  const displayRows = isOpsRole ? rows.filter(o => {
    if (role === 'CHEF') return ['PENDING', 'COOKING'].includes(o.status);
    if (role === 'WAITER') return ['PENDING', 'READY'].includes(o.status);
    if (role === 'CASHIER') return ['SERVED', 'PAID'].includes(o.status);
    return true;
  }) : rows;

  return (
    <section className="card">
      <h2>{title} Dashboard</h2>
      <p>Logged in as <strong>{session.user.fullName}</strong> ({session.user.email}){session.user.branch ? ` | ${session.user.branch}` : ''}</p>

      {stats && (
        <div className="stats-grid">
          {Object.entries(stats).map(([key, value]) => (
            <div key={key} className="stat"><span>{key}</span><strong>{String(value)}</strong></div>
          ))}
        </div>
      )}

      {isOpsRole ? (
        <div className="actions">
          <button onClick={fetchOrders} style={{ background: '#334155' }}>Refresh Orders</button>
          <button onClick={loadBranchMenu} style={{ background: '#1e40af' }}>View Branch Menu</button>
          {canPlaceOrder && (
            <button onClick={() => setPlacingOrder(p => !p)} style={{ background: '#15803d' }}>
              {placingOrder ? 'Cancel New Order' : 'New Order for Customer'}
            </button>
          )}
          <small className="muted">
            {role === 'CASHIER' ? 'Auto-refreshes every 15 s' : 'Auto-refreshes every 5 s'}
          </small>
        </div>
      ) : (
        <div className="actions">
          {role === 'ADMIN' && <>
            <button onClick={() => { setCreatingUser(false); setEditingUser(null); load('/users'); }}>Users</button>
            <button onClick={() => { setEditingUser(null); setCreatingUser(p => !p); }} style={{ background: '#7c3aed' }}>
              {creatingUser ? 'Cancel' : '+ Create User'}
            </button>
            <button onClick={() => { setCreatingUser(false); setEditingUser(null); load('/branches'); }}>Branches</button>
          </>}
          {(role === 'HEADQUARTERS_MANAGER' || role === 'ADMIN' || role === 'BRANCH_MANAGER') && (
            <><button onClick={() => load('/reports/branch-performance')}>Branch Performance</button><button onClick={() => load('/reports/sales-summary')}>Sales Summary</button></>
          )}
          {(role === 'ADMIN' || role === 'BRANCH_MANAGER') && <button onClick={() => load('/orders')}>Orders</button>}
          {(role === 'ADMIN' || role === 'BRANCH_MANAGER') && <button onClick={() => load('/tables')}>Tables</button>}
          {(role === 'HEADQUARTERS_MANAGER' || role === 'BRANCH_MANAGER' || role === 'ADMIN') && <button onClick={() => load('/receipts')}>Receipts</button>}
          <button onClick={() => load('/menu')}>Menu</button>
          {canPlaceOrder && (
            <button onClick={() => setPlacingOrder(p => !p)} style={{ background: '#15803d' }}>
              {placingOrder ? 'Cancel New Order' : 'New Order for Customer'}
            </button>
          )}
        </div>
      )}

      {isOpsRole && (
        <h3 style={{ margin: '18px 0 8px' }}>
          {role === 'CHEF' ? 'Kitchen Orders' : role === 'WAITER' ? 'Service Orders' : 'Billing Queue'}
        </h3>
      )}

      {pendingPaymentOrder && (
        <div className="cart-summary" style={{ background: '#fefce8', borderColor: '#fbbf24' }}>
          <h4>Confirm Payment — Order {pendingPaymentOrder.orderNumber}</h4>
          <p>Amount due: <strong>£{Number(pendingPaymentOrder.total).toFixed(2)}</strong></p>
          <label style={{ display: 'flex', gap: '10px', alignItems: 'center', fontWeight: 700, margin: '10px 0' }}>
            Payment Method:
            <select value={paymentMethod} onChange={e => setPaymentMethod(e.target.value as any)}
              style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '8px', font: 'inherit' }}>
              <option value="CASH">Cash</option>
              <option value="CARD">Card</option>
              <option value="ONLINE">Online</option>
            </select>
          </label>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button style={{ background: '#15803d' }} onClick={confirmPayment}>Confirm Payment & Issue Receipt</button>
            <button style={{ background: '#64748b' }} onClick={() => setPendingPaymentOrder(null)}>Cancel</button>
          </div>
        </div>
      )}

      {message && <p className="error">{message}</p>}

      {creatingUser && role === 'ADMIN' && (
        <CreateUserPanel
          onClose={() => setCreatingUser(false)}
          onCreated={() => { setCreatingUser(false); load('/users'); }}
        />
      )}

      {editingUser && role === 'ADMIN' && (
        <EditUserPanel
          user={editingUser}
          onClose={() => setEditingUser(null)}
          onUpdated={() => { setEditingUser(null); load('/users'); }}
        />
      )}

      <DataTable
        rows={displayRows}
        onEdit={role === 'ADMIN' ? (u => { setCreatingUser(false); setEditingUser(u); }) : undefined}
        onReady={role === 'CHEF' ? (o => updateStatus(o, 'READY')) : undefined}
        onSendToKitchen={role === 'WAITER' ? (o => updateStatus(o, 'COOKING')) : undefined}
        onMarkServed={role === 'WAITER' ? (o => updateStatus(o, 'SERVED')) : undefined}
        onIssueBill={role === 'CASHIER' && !pendingPaymentOrder ? setPendingPaymentOrder : undefined}
        onReceipt={!isOpsRole && (role === 'ADMIN' || role === 'BRANCH_MANAGER') ? generateReceipt : undefined}
      />

      {isOpsRole && menuRows.length > 0 && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '28px' }}>
            <h3 style={{ margin: 0 }}>Branch Menu</h3>
            <button onClick={() => setMenuRows([])} style={{ background: '#64748b' }}>Hide</button>
          </div>
          <DataTable rows={menuRows} />
        </>
      )}

      {placingOrder && (
        <StaffOrderPanel
          session={session}
          onClose={() => setPlacingOrder(false)}
          onOrderPlaced={() => { setPlacingOrder(false); fetchOrders(); }}
        />
      )}
    </section>
  );
}

const BRANCH_ROLES = ['BRANCH_MANAGER', 'CHEF', 'CASHIER', 'WAITER'];

function CreateUserPanel({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleName, setRoleName] = useState('WAITER');
  const [branchId, setBranchId] = useState('');
  const [branches, setBranches] = useState<AnyRow[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    apiFetch('/branches').then(setBranches).catch(() => {});
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(''); setSuccess('');
    try {
      const body: any = { fullName, email, password, roleName };
      if (BRANCH_ROLES.includes(roleName) && branchId) body.branchId = Number(branchId);
      const user = await apiFetch('/users', { method: 'POST', body: JSON.stringify(body) });
      setSuccess(`User "${user.fullName}" (${roleName.replace(/_/g, ' ')}) created successfully.`);
      setFullName(''); setEmail(''); setPassword(''); setBranchId('');
      onCreated();
    } catch (err: any) { setError(err.message); }
  }

  const selectStyle = { border: '1px solid #cbd5e1', borderRadius: '8px', padding: '8px 10px', font: 'inherit', width: '100%' };

  return (
    <div className="cart-summary" style={{ marginTop: '20px', maxWidth: '500px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h4 style={{ margin: 0 }}>Create New User</h4>
        <button onClick={onClose} style={{ background: '#64748b', padding: '6px 14px' }}>✕ Close</button>
      </div>
      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '12px' }}>
        <label style={{ display: 'grid', gap: '4px', fontWeight: 600 }}>
          Full Name
          <input required value={fullName} onChange={e => setFullName(e.target.value)} placeholder="e.g. John Smith" />
        </label>
        <label style={{ display: 'grid', gap: '4px', fontWeight: 600 }}>
          Email
          <input required type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="john@example.com" />
        </label>
        <label style={{ display: 'grid', gap: '4px', fontWeight: 600 }}>
          Password
          <input required type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Min. 6 characters" />
        </label>
        <label style={{ display: 'grid', gap: '4px', fontWeight: 600 }}>
          Role
          <select value={roleName} onChange={e => { setRoleName(e.target.value); setBranchId(''); }} style={selectStyle}>
            <option value="ADMIN">Admin</option>
            <option value="HEADQUARTERS_MANAGER">Headquarters Manager</option>
            <option value="BRANCH_MANAGER">Branch Manager</option>
            <option value="CHEF">Chef</option>
            <option value="CASHIER">Cashier</option>
            <option value="WAITER">Waiter</option>
            <option value="CUSTOMER">Customer</option>
            <option value="OPEN_AREA">Open Area</option>
          </select>
        </label>
        {BRANCH_ROLES.includes(roleName) && (
          <label style={{ display: 'grid', gap: '4px', fontWeight: 600 }}>
            Branch <span style={{ color: '#ef4444', fontWeight: 400, fontSize: '0.85em' }}>(required for this role)</span>
            <select required value={branchId} onChange={e => setBranchId(e.target.value)} style={selectStyle}>
              <option value="">-- Select Branch --</option>
              {branches.map((b: AnyRow) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
        )}
        {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
        {success && <p className="success" style={{ margin: 0 }}>{success}</p>}
        <button type="submit" style={{ background: '#15803d' }}>Create User</button>
      </form>
    </div>
  );
}

function EditUserPanel({ user, onClose, onUpdated }: { user: AnyRow; onClose: () => void; onUpdated: () => void }) {
  const currentRole = user.role?.name || '';
  const [roleName, setRoleName] = useState(currentRole);
  const [branchId, setBranchId] = useState(String(user.branchId || ''));
  const [isActive, setIsActive] = useState(user.isActive !== false);
  const [branches, setBranches] = useState<AnyRow[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    apiFetch('/branches').then(setBranches).catch(() => {});
  }, []);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(''); setSuccess('');
    try {
      const body: any = { roleName, isActive };
      body.branchId = BRANCH_ROLES.includes(roleName) && branchId ? Number(branchId) : null;
      await apiFetch(`/users/${user.id}`, { method: 'PATCH', body: JSON.stringify(body) });
      setSuccess('User updated successfully.');
      onUpdated();
    } catch (err: any) { setError(err.message); }
  }

  const selectStyle = { border: '1px solid #cbd5e1', borderRadius: '8px', padding: '8px 10px', font: 'inherit', width: '100%' };

  return (
    <div className="cart-summary" style={{ marginTop: '20px', maxWidth: '500px', borderColor: '#7c3aed' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <div>
          <h4 style={{ margin: 0 }}>Edit User</h4>
          <p style={{ margin: '2px 0 0', fontSize: '0.9em', color: '#64748b' }}>{user.fullName} — {user.email}</p>
        </div>
        <button onClick={onClose} style={{ background: '#64748b', padding: '6px 14px' }}>✕ Close</button>
      </div>
      <form onSubmit={handleSubmit} style={{ display: 'grid', gap: '12px' }}>
        <label style={{ display: 'grid', gap: '4px', fontWeight: 600 }}>
          Role
          <select value={roleName} onChange={e => { setRoleName(e.target.value); setBranchId(''); }} style={selectStyle}>
            <option value="ADMIN">Admin</option>
            <option value="HEADQUARTERS_MANAGER">Headquarters Manager</option>
            <option value="BRANCH_MANAGER">Branch Manager</option>
            <option value="CHEF">Chef</option>
            <option value="CASHIER">Cashier</option>
            <option value="WAITER">Waiter</option>
            <option value="CUSTOMER">Customer</option>
            <option value="OPEN_AREA">Open Area</option>
          </select>
        </label>
        {BRANCH_ROLES.includes(roleName) && (
          <label style={{ display: 'grid', gap: '4px', fontWeight: 600 }}>
            Branch <span style={{ color: '#ef4444', fontWeight: 400, fontSize: '0.85em' }}>(required for this role)</span>
            <select required value={branchId} onChange={e => setBranchId(e.target.value)} style={selectStyle}>
              <option value="">-- Select Branch --</option>
              {branches.map((b: AnyRow) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
        )}
        <label style={{ display: 'flex', gap: '10px', alignItems: 'center', fontWeight: 600, cursor: 'pointer' }}>
          <input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} style={{ width: '18px', height: '18px' }} />
          Active (uncheck to deactivate / suspend)
        </label>
        {error && <p className="error" style={{ margin: 0 }}>{error}</p>}
        {success && <p className="success" style={{ margin: 0 }}>{success}</p>}
        <button type="submit" style={{ background: '#7c3aed' }}>Save Changes</button>
      </form>
    </div>
  );
}

function DataTable({ rows, onEdit, onReady, onSendToKitchen, onMarkServed, onIssueBill, onReceipt }: {
  rows: AnyRow[];
  onEdit?: (row: AnyRow) => void;
  onReady?: (row: AnyRow) => void;
  onSendToKitchen?: (row: AnyRow) => void;
  onMarkServed?: (row: AnyRow) => void;
  onIssueBill?: (row: AnyRow) => void;
  onReceipt?: (row: AnyRow) => void;
}) {
  if (!rows.length) return (
    <p className="muted">
      {onReady ? 'No active kitchen orders.' : onMarkServed || onSendToKitchen ? 'No orders requiring service.' : onIssueBill ? 'No orders awaiting payment.' : 'Click a button above to load data.'}
    </p>
  );
  const cols = Object.keys(flatten(rows[0])).slice(0, 8);
  const token = JSON.parse(localStorage.getItem('steakz-session') || '{}').token || '';
  return (
    <div className="table-wrap">
      <table>
        <thead><tr>{cols.map(col => <th key={col}>{col}</th>)}<th>Action</th></tr></thead>
        <tbody>
          {rows.map(row => {
            const flat = flatten(row);
            return (
              <tr key={row.id || row.branchId || JSON.stringify(row).slice(0, 20)}>
                {cols.map(col => <td key={col}>{String(flat[col] ?? '')}</td>)}
                <td>
                  {onEdit && row.email && (
                    <button onClick={() => onEdit(row)} style={{ background: '#7c3aed', marginRight: '6px' }}>Edit Role</button>
                  )}
                  {onReady && ['PENDING', 'COOKING'].includes(row.status) && (
                    <button onClick={() => onReady(row)} style={{ background: '#92400e' }}>Mark Ready</button>
                  )}
                  {onSendToKitchen && row.status === 'PENDING' && (
                    <button onClick={() => onSendToKitchen(row)} style={{ background: '#b45309' }}>Send to Kitchen</button>
                  )}
                  {onMarkServed && row.status === 'READY' && (
                    <button onClick={() => onMarkServed(row)} style={{ background: '#15803d' }}>Mark Served</button>
                  )}
                  {onIssueBill && row.status === 'SERVED' && (
                    <button onClick={() => onIssueBill(row)} style={{ background: '#1e40af' }}>Issue Bill</button>
                  )}
                  {row.receipt?.id && (
                    <a className="button-link" href={`${API_URL}/receipts/${row.receipt.id}/pdf?token=${token}`} target="_blank" rel="noreferrer">View PDF</a>
                  )}
                  {row.receiptNumber && !row.receipt && (
                    <a className="button-link" href={`${API_URL}/receipts/${row.id}/pdf?token=${token}`} target="_blank" rel="noreferrer">View PDF</a>
                  )}
                  {onReceipt && row.orderNumber && !row.receipt && (
                    <button onClick={() => onReceipt(row)}>Generate Receipt</button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function flatten(row: AnyRow) {
  const flat: AnyRow = {};
  for (const [key, value] of Object.entries(row)) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if ('name' in value) flat[key] = value.name;
      else if ('fullName' in value) flat[key] = value.fullName;
      else flat[key] = JSON.stringify(value);
    } else if (Array.isArray(value)) {
      flat[key] = `${value.length} item(s)`;
    } else flat[key] = value;
  }
  return flat;
}

export default App;
