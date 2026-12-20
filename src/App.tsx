import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, ArrowRight, Bike, Check, CheckCircle2, ChevronDown, CircleDollarSign,
  Clock3, FileText, LayoutDashboard, LogOut, MapPin, Menu, Package, Plus, RefreshCw, Route,
  Settings, ShieldCheck, ShoppingBag, ShoppingBasket, Truck, Upload, UserPlus, Users, Wallet,
  X, Navigation, LocateFixed, AlertTriangle, ExternalLink, Eye, Search, ClipboardList, MessageCircle, Send, UserCircle, Store
} from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabaseClient'

type Role = 'customer' | 'admin' | 'agent'
type Point = { lat: number; lng: number; accuracy?: number }
type Order = {
  id: string; customer_id: string; category: string; item_description: string; recipient_name?: string | null;
  recipient_phone?: string | null; pickup_lat: number; pickup_lng: number; destination_lat: number;
  destination_lng: number; route_distance_m: number; route_duration_s: number; total_price_etb: number;
  status: string; payment_status: string; payment_receipt_path?: string | null; assigned_agent_id?: string | null;
  created_at: string; route_geometry?: any; payment_review_note?: string | null
}
type Agent = { user_id: string; display_name: string | null; phone: string | null; active: boolean }
type Settings = { base_fee_etb: number | null; rate_per_km_etb: number | null; bank_name: string | null; account_name: string | null; account_number: string | null }
type Stats = { total_users: number; total_agents: number; total_deliveries: number; awaiting_payment: number; awaiting_assignment: number; active_deliveries: number; completed_deliveries: number }

const categories = [
  { name: 'Package', icon: Package, detail: 'Parcels, boxes and personal items' },
  { name: 'Document', icon: FileText, detail: 'Letters, files and important papers' },
  { name: 'Food', icon: ShoppingBag, detail: 'Meals and restaurant orders' },
  { name: 'Groceries', icon: ShoppingBasket, detail: 'Daily essentials and shopping' },
  { name: 'Shopping', icon: Wallet, detail: 'Items collected from local shops' },
  { name: 'Other', icon: Truck, detail: 'Other items you need moved' },
]
const statusLabel: Record<string, string> = {
  awaiting_payment: 'Awaiting payment', payment_submitted: 'Payment under review', payment_rejected: 'Payment rejected',
  paid: 'Paid · awaiting assignment', assigned: 'Agent assigned', agent_en_route_pickup: 'Agent heading to pickup',
  picked_up: 'Item collected', in_transit: 'On the way', delivered: 'Delivered', cancelled: 'Cancelled'
}
const money = (n: number | null | undefined) => n == null ? 'Not set' : new Intl.NumberFormat('en-ET', { maximumFractionDigits: 2 }).format(n) + ' ETB'
const shortId = (id: string) => id.slice(0, 8).toUpperCase()
const pointText = (lat: number, lng: number) => lat.toFixed(5) + ', ' + lng.toFixed(5)
const mapUrl = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
const directionsUrl = (a: Order) => `https://www.google.com/maps/dir/?api=1&origin=${a.pickup_lat},${a.pickup_lng}&destination=${a.destination_lat},${a.destination_lng}&travelmode=driving`

function getPosition(): Promise<Point> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location is not available in this browser.'))
    navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      e => reject(new Error(e.code === 1 ? 'Please allow location access in your browser settings.' : e.code === 2 ? 'Your location could not be detected. Try again outdoors.' : 'Location request timed out. Try again.')),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 }
    )
  })
}
function formatDate(value: string) { return new Date(value).toLocaleString() }

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [role, setRole] = useState<Role>('customer')
  const [booting, setBooting] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signup')
  const [authOpen, setAuthOpen] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [page, setPage] = useState('overview')
  const [mobileNav, setMobileNav] = useState(false)
  const [busy, setBusy] = useState('')
  const [toast, setToast] = useState('')
  const [orders, setOrders] = useState<Order[]>([])
  const [agents, setAgents] = useState<Agent[]>([])
  const [stats, setStats] = useState<Stats | null>(null)
  const [settings, setSettings] = useState<Settings>({ base_fee_etb: null, rate_per_km_etb: null, bank_name: '', account_name: '', account_number: '' })
  const [locations, setLocations] = useState<Record<string, any>>({})
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('all')
  const [category, setCategory] = useState('Package')
  const [description, setDescription] = useState('')
  const [recipientName, setRecipientName] = useState('')
  const [recipientPhone, setRecipientPhone] = useState('')
  const [pickup, setPickup] = useState<Point | null>(null)
  const [destination, setDestination] = useState<Point | null>(null)
  const [orderResult, setOrderResult] = useState<any>(null)
  const [agentEmail, setAgentEmail] = useState('')
  const [agentPhone, setAgentPhone] = useState('')
  const [selectedAgent, setSelectedAgent] = useState<Record<string, string>>({})
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({})
  const [profileName, setProfileName] = useState('')
  const [chatMessages, setChatMessages] = useState<any[]>([])
  const [chatDraft, setChatDraft] = useState('')
  const [chatRecipientId, setChatRecipientId] = useState('')
  const [liveEnabled, setLiveEnabled] = useState<Record<string, boolean>>({})
  const customerWatchers = useRef<Record<string, number>>({})

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 4200) }

  const resolveRole = useCallback(async (userId: string): Promise<Role> => {
    const [admin, agent] = await Promise.all([
      supabase.from('admin_users').select('user_id').eq('user_id', userId).maybeSingle(),
      supabase.from('yoya_agents').select('user_id,active').eq('user_id', userId).maybeSingle()
    ])
    if (admin.data) return 'admin'
    if (agent.data?.active) return 'agent'
    return 'customer'
  }, [])

  const refresh = useCallback(async (currentRole = role, userId = session?.user.id) => {
    if (!userId) return
    if (currentRole === 'admin') {
      const [o, a, s, cfg] = await Promise.all([
        supabase.from('delivery_orders').select('*').order('created_at', { ascending: false }).limit(150),
        supabase.from('yoya_agents').select('user_id,display_name,phone,active').order('created_at', { ascending: false }),
        supabase.rpc('admin_dashboard_stats'),
        supabase.from('yoya_settings').select('base_fee_etb,rate_per_km_etb,bank_name,account_name,account_number').eq('id', 1).single()
      ])
      if (o.error) throw o.error
      if (a.error) throw a.error
      setOrders((o.data || []) as Order[])
      setAgents((a.data || []) as Agent[])
      const { data: chatRows } = await supabase.from('yoya_chat_messages').select('*').order('created_at', { ascending: true }).limit(500)
      setChatMessages(chatRows || [])
      if (s.data) setStats(s.data as Stats)
      if (cfg.data) setSettings(cfg.data as Settings)
      const activeOrders = (o.data || []).filter((x: any) => x.assigned_agent_id && !['delivered','cancelled'].includes(x.status))
      if (activeOrders.length) {
        const ids = activeOrders.map((x: any) => x.id)
        const [agentLoc, customerLoc] = await Promise.all([
          supabase.from('agent_live_locations').select('*').in('order_id', ids),
          supabase.from('customer_live_locations').select('*').in('order_id', ids)
        ])
        const next: Record<string, any> = {}
        ;(agentLoc.data || []).forEach((x: any) => { next[x.order_id] = { ...next[x.order_id], agent: x } })
        ;(customerLoc.data || []).forEach((x: any) => { next[x.order_id] = { ...next[x.order_id], customer: x } })
        setLocations(next)
      } else setLocations({})
    } else if (currentRole === 'agent') {
      const { data, error: queryError } = await supabase.from('delivery_orders').select('*').eq('assigned_agent_id', userId).order('created_at', { ascending: false })
      if (queryError) throw queryError
      const assigned = (data || []) as Order[]
      setOrders(assigned)
      const activeIds = assigned.filter(o => !['delivered','cancelled'].includes(o.status)).map(o => o.id)
      if (activeIds.length) {
        const { data: liveRows } = await supabase.from('customer_live_locations').select('*').in('order_id', activeIds)
        const next: Record<string, any> = {}
        ;(liveRows || []).forEach((x: any) => { next[x.order_id] = { customer: x } })
        setLocations(next)
      } else setLocations({})
    } else {
      const { data, error: queryError } = await supabase.from('delivery_orders').select('*').eq('customer_id', userId).order('created_at', { ascending: false })
      if (queryError) throw queryError
      setOrders((data || []) as Order[])
      const { data: chatRows } = await supabase.from('yoya_chat_messages').select('*').eq('customer_id', userId).order('created_at', { ascending: true }).limit(300)
      setChatMessages(chatRows || [])
      const { data: cfg } = await supabase.from('yoya_settings').select('base_fee_etb,rate_per_km_etb,bank_name,account_name,account_number').eq('id', 1).single()
      if (cfg) setSettings(cfg as Settings)
    }
  }, [role, session?.user.id])

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const next = data.session
      setSession(next)
      if (next?.user) {
        const [r, p] = await Promise.all([
          resolveRole(next.user.id),
          supabase.from('profiles').select('full_name').eq('id', next.user.id).maybeSingle()
        ])
        setRole(r)
        setProfileName(p.data?.full_name || next.user.user_metadata?.full_name || next.user.email || 'YOYA user')
      }
      setBooting(false)
    }).catch(() => setBooting(false))
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, next) => {
      setSession(next)
      if (next?.user) {
        const r = await resolveRole(next.user.id)
        setRole(r)
        setProfileName(next.user.user_metadata?.full_name || next.user.email || 'YOYA user')
        setPage('overview')
      } else {
        setRole('customer')
        setOrders([])
        setAgents([])
      }
    })
    return () => subscription.unsubscribe()
  }, [resolveRole])

  useEffect(() => {
    if (!session?.user.id) return
    refresh(role, session.user.id).catch(e => notify(e.message || 'Could not load your dashboard.'))
  }, [session?.user.id, role, refresh])

  useEffect(() => () => {
    Object.values(customerWatchers.current).forEach(id => navigator.geolocation?.clearWatch(id))
  }, [])

  const activeAgentOrders = useMemo(() => orders.filter(o => ['assigned','agent_en_route_pickup','picked_up','in_transit'].includes(o.status)), [orders])
  const activeAgentOrderIds = activeAgentOrders.map(o => o.id).sort().join(',')

  useEffect(() => {
    if (role === 'admin' && !chatRecipientId && chatMessages.length) setChatRecipientId(chatMessages[0].customer_id)
  }, [role, chatMessages, chatRecipientId])

  useEffect(() => {
    if (!session?.user.id) return
    const channel = supabase.channel('yoya-dashboard-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'delivery_orders' }, () => refresh(role, session.user.id).catch(() => {}))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'yoya_chat_messages' }, () => refresh(role, session.user.id).catch(() => {}))
    if (role === 'admin') {
      channel
        .on('postgres_changes', { event: '*', schema: 'public', table: 'agent_live_locations' }, () => refresh(role, session.user.id).catch(() => {}))
        .on('postgres_changes', { event: '*', schema: 'public', table: 'customer_live_locations' }, () => refresh(role, session.user.id).catch(() => {}))
    }
    channel.subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [session?.user.id, role, refresh])

  useEffect(() => {
    if (!session?.user.id || role !== 'agent') return
    const active = activeAgentOrders
    if (!active.length || !('geolocation' in navigator)) return
    let watchId: number | undefined
    let mounted = true
    const begin = () => {
      watchId = navigator.geolocation.watchPosition(async p => {
        if (!mounted) return
        for (const order of active) {
          await supabase.from('agent_live_locations').upsert({
            order_id: order.id, agent_id: session.user.id, lat: p.coords.latitude, lng: p.coords.longitude,
            accuracy_m: p.coords.accuracy, heading: p.coords.heading, speed_mps: p.coords.speed, updated_at: new Date().toISOString()
          })
        }
      }, () => {}, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 })
    }
    begin()
    return () => { mounted = false; if (watchId !== undefined) navigator.geolocation.clearWatch(watchId) }
  }, [session?.user.id, role, activeAgentOrderIds])

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setAuthBusy(true); setError(''); setNotice('')
    try {
      const clean = email.trim().toLowerCase()
      if (authMode === 'signup') {
        const { data, error: e } = await supabase.auth.signUp({ email: clean, password, options: { data: { full_name: fullName.trim() } } })
        if (e) throw e
        if (!data.session) setNotice('Check your email for the confirmation link, then log in.')
        else setAuthOpen(false)
      } else {
        const { error: e } = await supabase.auth.signInWithPassword({ email: clean, password })
        if (e) throw e
        setAuthOpen(false)
      }
    } catch (e) { setError(e instanceof Error ? e.message : 'Authentication failed.') }
    finally { setAuthBusy(false) }
  }
  async function sendChatMessage(event: FormEvent) {
    event.preventDefault()
    if (!session?.user.id || !chatDraft.trim()) return
    const customerId = role === 'admin' ? chatRecipientId : session.user.id
    if (role === 'admin' && !customerId) return notify('Choose a customer conversation first.')
    setBusy('chat-send')
    try {
      const { error: sendError } = await supabase.from('yoya_chat_messages').insert({
        customer_id: customerId, sender_id: session.user.id, sender_role: role === 'admin' ? 'admin' : 'customer',
        message_type: 'text', body: chatDraft.trim()
      })
      if (sendError) throw sendError
      setChatDraft('')
      await refresh(role, session.user.id)
    } catch (e) { notify(e instanceof Error ? e.message : 'Message could not be sent.') }
    finally { setBusy('') }
  }
  async function sendChatLocation() {
    if (!session?.user.id) return
    setBusy('chat-location')
    try {
      const point = await getPosition()
      const { error: sendError } = await supabase.from('yoya_chat_messages').insert({
        customer_id: session.user.id, sender_id: session.user.id, sender_role: 'customer',
        message_type: 'location', body: 'Shared current GPS location', latitude: point.lat,
        longitude: point.lng, location_accuracy_m: point.accuracy ?? null
      })
      if (sendError) throw sendError
      await refresh('customer', session.user.id)
      notify('Your GPS location was shared with YOYA support.')
    } catch (e) { notify(e instanceof Error ? e.message : 'Could not share location.') }
    finally { setBusy('') }
  }
  async function signOut() { await supabase.auth.signOut(); setAuthOpen(false); setPage('overview') }
  function showAuth(mode: 'signin' | 'signup') { setAuthMode(mode); setAuthOpen(true); setError(''); setNotice('') }

  async function captureLocation(which: 'pickup' | 'destination') {
    setBusy(which); setError('')
    try {
      const p = await getPosition()
      if (which === 'pickup') setPickup(p); else setDestination(p)
      notify(which === 'pickup' ? 'Pickup GPS location captured.' : 'Destination GPS location captured.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not get location.') }
    finally { setBusy('') }
  }
  async function createDelivery(event: FormEvent) {
    event.preventDefault()
    if (!pickup || !destination) return setError('Share both pickup and destination locations before continuing.')
    setBusy('create'); setError('')
    try {
      const { data, error: invokeError } = await supabase.functions.invoke('yoya-create-delivery', {
        body: { pickup, destination, category, item_description: description, recipient_name: recipientName, recipient_phone: recipientPhone }
      })
      if (invokeError) {
        const context = (invokeError as any).context
        if (context instanceof Response) {
          const payload = await context.clone().json().catch(() => null)
          throw new Error(payload?.error || payload?.message || invokeError.message)
        }
        throw invokeError
      }
      if (data?.error) throw new Error(data.error)
      setOrderResult(data); setDescription(''); setPickup(null); setDestination(null); setRecipientName(''); setRecipientPhone('')
      await refresh('customer', session?.user.id)
      notify('Delivery request created. Complete the bank transfer and upload your receipt.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create delivery.') }
    finally { setBusy('') }
  }
  async function uploadReceipt(order: Order, file?: File) {
    if (!file || !session?.user.id) return
    if (!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type)) return notify('Upload a JPG, PNG, WebP or PDF receipt.')
    if (file.size > 5 * 1024 * 1024) return notify('Receipt must be 5 MB or smaller.')
    setBusy('receipt-' + order.id)
    try {
      const path = `${order.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`
      const { error: uploadError } = await supabase.storage.from('yoya-payment-receipts').upload(path, file, { contentType: file.type, upsert: false })
      if (uploadError) throw uploadError
      const { error: rpcError } = await supabase.rpc('customer_submit_payment', { p_order_id: order.id, p_receipt_path: path })
      if (rpcError) throw rpcError
      await refresh('customer', session.user.id); notify('Receipt uploaded. YOYA admin will review your payment.')
    } catch (e) { notify(e instanceof Error ? e.message : 'Receipt upload failed.') }
    finally { setBusy('') }
  }
  async function openReceipt(order: Order) {
    if (!order.payment_receipt_path) return
    setBusy('view-' + order.id)
    try {
      const { data, error: e } = await supabase.storage.from('yoya-payment-receipts').createSignedUrl(order.payment_receipt_path, 300)
      if (e) throw e
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
    } catch (e) { notify(e instanceof Error ? e.message : 'Could not open receipt.') }
    finally { setBusy('') }
  }
  async function reviewPayment(order: Order, approved: boolean) {
    setBusy('review-' + order.id)
    try {
      const { error: e } = await supabase.rpc('admin_review_payment', { p_order_id: order.id, p_approved: approved, p_note: reviewNotes[order.id] || null })
      if (e) throw e
      await refresh('admin', session?.user.id); notify(approved ? 'Payment approved.' : 'Payment rejected.')
    } catch (e) { notify(e instanceof Error ? e.message : 'Could not review payment.') }
    finally { setBusy('') }
  }
  async function assignAgent(order: Order) {
    const agentId = selectedAgent[order.id]
    if (!agentId) return notify('Choose an agent first.')
    setBusy('assign-' + order.id)
    try {
      const { error: e } = await supabase.rpc('admin_assign_delivery', { p_order_id: order.id, p_agent_id: agentId })
      if (e) throw e
      await refresh('admin', session?.user.id); notify('Delivery assigned to the selected agent.')
    } catch (e) { notify(e instanceof Error ? e.message : 'Could not assign delivery.') }
    finally { setBusy('') }
  }
  async function addAgent(event: FormEvent) {
    event.preventDefault(); setBusy('agent')
    try {
      const { data, error: e } = await supabase.rpc('admin_add_agent', { p_email: agentEmail.trim().toLowerCase() })
      if (e) throw e
      if (agentPhone.trim()) {
        const { error: updateError } = await supabase.from('yoya_agents').update({ phone: agentPhone.trim() }).eq('user_id', data)
        if (updateError) throw updateError
      }
      setAgentEmail(''); setAgentPhone(''); await refresh('admin', session?.user.id); notify('Existing YOYA account added as an agent.')
    } catch (e) { notify(e instanceof Error ? e.message : 'Could not add agent. They may need to create a customer account first.') }
    finally { setBusy('') }
  }
  async function toggleAgent(agent: Agent) {
    setBusy('agent-' + agent.user_id)
    const { error: e } = await supabase.from('yoya_agents').update({ active: !agent.active }).eq('user_id', agent.user_id)
    if (e) notify(e.message); else { await refresh('admin', session?.user.id); notify(agent.active ? 'Agent deactivated.' : 'Agent activated.') }
    setBusy('')
  }
  async function saveSettings(event: FormEvent) {
    event.preventDefault(); setBusy('settings')
    try {
      const payload = { ...settings, updated_at: new Date().toISOString(), updated_by: session?.user.id }
      const { error: e } = await supabase.from('yoya_settings').update(payload).eq('id', 1)
      if (e) throw e
      notify('Pricing and bank details saved.')
    } catch (e) { notify(e instanceof Error ? e.message : 'Could not save settings.') }
    finally { setBusy('') }
  }
  async function updateAgentStatus(order: Order, next: string) {
    setBusy('status-' + order.id)
    try {
      const { error: e } = await supabase.rpc('agent_update_delivery_status', { p_order_id: order.id, p_status: next })
      if (e) throw e
      await refresh('agent', session?.user.id); notify('Delivery status updated.')
    } catch (e) { notify(e instanceof Error ? e.message : 'Could not update status.') }
    finally { setBusy('') }
  }
  async function setCustomerLive(order: Order, enabled: boolean) {
    if (!session?.user.id) return
    setBusy('live-' + order.id)
    try {
      if (!enabled) {
        const watcher = customerWatchers.current[order.id]
        if (watcher !== undefined) navigator.geolocation.clearWatch(watcher)
        delete customerWatchers.current[order.id]
        const { error: e } = await supabase.from('customer_live_locations').update({ sharing: false, updated_at: new Date().toISOString() }).eq('order_id', order.id)
        if (e) throw e
        setLiveEnabled(v => ({ ...v, [order.id]: false })); notify('Live location sharing stopped.')
        return
      }
      if (customerWatchers.current[order.id] !== undefined) navigator.geolocation.clearWatch(customerWatchers.current[order.id])
      const p = await getPosition()
      const { error: e } = await supabase.from('customer_live_locations').upsert({ order_id: order.id, customer_id: session.user.id, lat: p.lat, lng: p.lng, accuracy_m: p.accuracy, sharing: true, updated_at: new Date().toISOString() })
      if (e) throw e
      const watcher = navigator.geolocation.watchPosition(async pos => {
        await supabase.from('customer_live_locations').upsert({ order_id: order.id, customer_id: session.user.id, lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy_m: pos.coords.accuracy, sharing: true, updated_at: new Date().toISOString() })
      }, () => notify('Live GPS update paused. Check location permission and connection.'), { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 })
      customerWatchers.current[order.id] = watcher
      setLiveEnabled(v => ({ ...v, [order.id]: true })); notify('Live location sharing is active for this delivery.')
    } catch (e) { notify(e instanceof Error ? e.message : 'Could not share live location.') }
    finally { setBusy('') }
  }

  const visibleOrders = useMemo(() => orders.filter(o => {
    const matches = (o.id + ' ' + o.item_description + ' ' + o.category).toLowerCase().includes(search.toLowerCase())
    return matches && (filter === 'all' || o.status === filter || o.payment_status === filter)
  }), [orders, search, filter])
  const title = role === 'admin' ? 'Admin workspace' : role === 'agent' ? 'Agent workspace' : 'Your deliveries'
  const navItems = role === 'admin'
    ? [{ id: 'overview', label: 'Overview', icon: LayoutDashboard }, { id: 'orders', label: 'All deliveries', icon: ClipboardList }, { id: 'payments', label: 'Payment review', icon: Wallet }, { id: 'agents', label: 'Agents', icon: Bike }, { id: 'tracking', label: 'Live tracking', icon: Navigation }, { id: 'chat', label: 'Support inbox', icon: MessageCircle }, { id: 'settings', label: 'Pricing & bank', icon: Settings }]
    : role === 'agent'
      ? [{ id: 'overview', label: 'My assigned jobs', icon: LayoutDashboard }, { id: 'tracking', label: 'Location sharing', icon: Navigation }]
      : [{ id: 'overview', label: 'Overview', icon: LayoutDashboard }, { id: 'orders', label: 'Deliveries', icon: Package }, { id: 'chat', label: 'Chat with YOYA', icon: MessageCircle }, { id: 'account', label: 'Account', icon: UserCircle }, { id: 'market', label: 'Market', icon: Store }]

  if (booting) return <main className="boot-screen"><span className="brand-symbol">Y</span><span>YOYA DELIVERY</span><span className="boot-dot"/></main>

  return (
    <main className="app-shell">
      {!session ? <Landing onLogin={() => showAuth('signin')} onSignup={() => showAuth('signup')} /> : (
        <div className="workspace">
          <aside className={mobileNav ? 'sidebar sidebar-open' : 'sidebar'}>
            <a className="brand-lockup" href="/" onClick={e => { e.preventDefault(); setPage('overview') }}><span className="brand-symbol">Y</span><span className="brand-word">YOYA<span>DELIVERY</span></span></a>
            <div className="workspace-label">{role === 'admin' ? 'CONTROL CENTRE' : role === 'agent' ? 'FIELD OPERATIONS' : 'CUSTOMER PORTAL'}</div>
            <nav className="side-nav">{navItems.map(({ id, label, icon: Icon }) => <button key={id} className={page === id ? 'side-link active' : 'side-link'} onClick={() => { setPage(id); setMobileNav(false) }}><Icon size={17}/>{label}{id === 'payments' && orders.some(o => o.payment_status === 'submitted') && <span className="nav-count">{orders.filter(o => o.payment_status === 'submitted').length}</span>}</button>)}</nav>
            <div className="sidebar-bottom"><div className="profile-mini"><span className="avatar">{(profileName || 'Y').slice(0,1).toUpperCase()}</span><span><b>{profileName}</b><small>{role}</small></span></div><button className="side-link signout" onClick={signOut}><LogOut size={16}/> Sign out</button></div>
          </aside>
          {mobileNav && <button className="nav-scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation"/>}
          <section className="main-panel">
            <header className="workspace-topbar"><div className="topbar-leading"><button className="mobile-nav-trigger" onClick={() => setMobileNav(v => !v)} aria-label="Open navigation"><Menu size={19}/></button>{page !== 'overview' && <button className="back-button" onClick={() => { setPage('overview'); setMobileNav(false) }} title="Back to overview"><ArrowRight className="back-arrow" size={16}/> <span>Back</span></button>}<div><span className="top-kicker">YOYA DELIVERY / {role.toUpperCase()}</span><h1>{page === 'new' ? 'Create a delivery' : navItems.find(n => n.id === page)?.label || (page === 'new' ? 'Create a delivery' : title)}</h1></div></div><div className="topbar-right"><span className="secure-pill"><ShieldCheck size={14}/> Secure workspace</span><button className={refreshing?'icon-button is-spinning':'icon-button'} onClick={async () => { setRefreshing(true); try { await refresh() } catch(e) { notify(e instanceof Error?e.message:'Refresh failed') } finally { setRefreshing(false) } }} title="Refresh data" aria-label="Refresh data" disabled={refreshing}><RefreshCw size={16}/></button><span className="avatar top-avatar">{(profileName || 'Y').slice(0,1).toUpperCase()}</span></div></header>
            <div className="page-content">
              {role === 'customer' && page === 'overview' && <CustomerOverview orders={orders} onNew={() => setPage('new')} onOrders={() => setPage('orders')} onMarket={() => setPage('market')} onLive={setCustomerLive} liveEnabled={liveEnabled} busy={busy}/>}
              {role === 'customer' && page === 'new' && <section className="panel-card form-panel"><div className="panel-heading"><div><span className="eyebrow-small">NEW REQUEST</span><h2>Where should we take it?</h2><p>Share the pickup and recipient's destination using GPS.</p></div><span className="panel-icon"><Package/></span></div>
                {orderResult ? <div className="success-result"><CheckCircle2 size={34}/><h3>Delivery request created</h3><p>Reference #{shortId(orderResult.order.id)} · {money(orderResult.order.total_price_etb)}</p><p>Transfer the exact amount to the account below, then upload your payment receipt from My deliveries.</p><BankDetails payment={orderResult.payment}/><button className="btn-primary" onClick={() => { setOrderResult(null); setPage('orders') }}>View my delivery <ArrowRight size={16}/></button></div> : <form onSubmit={createDelivery} className="delivery-form">
                  <div className="form-grid"><label>What are you sending?<select value={category} onChange={e => setCategory(e.target.value)}>{categories.map(c => <option key={c.name}>{c.name}</option>)}</select></label><label>Item description<input value={description} onChange={e => setDescription(e.target.value)} minLength={2} maxLength={500} required placeholder="Describe the item to be delivered"/></label><label>Recipient name <span className="optional">Optional</span><input value={recipientName} onChange={e => setRecipientName(e.target.value)} placeholder="Who will receive it?"/></label><label>Recipient phone <span className="optional">Optional</span><input value={recipientPhone} onChange={e => setRecipientPhone(e.target.value)} placeholder="+251..."/></label></div>
                  <div className="location-grid"><LocationPicker title="Pickup location" description="Where should the agent collect your item?" point={pickup} onClick={() => captureLocation('pickup')} busy={busy === 'pickup'}/><LocationPicker title="Recipient destination" description="Capture the recipient's current GPS position." point={destination} onClick={() => captureLocation('destination')} busy={busy === 'destination'}/></div>
                  <div className="notice-line"><AlertTriangle size={15}/> GPS works best outdoors. Ask the recipient to share their location from their phone if they are somewhere else.</div>
                  {error && <p className="inline-error">{error}</p>}
                  <button className="btn-primary btn-wide" disabled={busy === 'create'}>{busy === 'create' ? 'Calculating route & price…' : 'Calculate price & continue'} <ArrowRight size={16}/></button>
                </form>}</section>}
              {role === 'customer' && page === 'orders' && <OrderList orders={visibleOrders} role={role} onUpload={uploadReceipt} busy={busy} onLive={setCustomerLive} liveEnabled={liveEnabled}/>}
              {role === 'customer' && page === 'chat' && <ChatPanel messages={chatMessages} userId={session.user.id} draft={chatDraft} setDraft={setChatDraft} onSend={sendChatMessage} onShareLocation={sendChatLocation} busy={busy}/>}
              {role === 'customer' && page === 'account' && <AccountPanel name={profileName} email={session.user.email || ''} role={role} onSignOut={signOut}/>}
              {role === 'customer' && page === 'market' && <MarketComingSoon onDelivery={ () => setPage('new') }/>}
              {role === 'admin' && page === 'overview' && <AdminOverview stats={stats} orders={orders} agents={agents} onNavigate={setPage}/>}
              {role === 'admin' && page === 'orders' && <AdminOrders orders={visibleOrders} agents={agents} selectedAgent={selectedAgent} setSelectedAgent={setSelectedAgent} onAssign={assignAgent} busy={busy} search={search} setSearch={setSearch} filter={filter} setFilter={setFilter} onRefresh={() => refresh('admin', session.user.id)}/>}
              {role === 'admin' && page === 'payments' && <PaymentReview orders={orders.filter(o => o.payment_status === 'submitted')} notes={reviewNotes} setNotes={setReviewNotes} onOpen={openReceipt} onReview={reviewPayment} busy={busy}/>}
              {role === 'admin' && page === 'agents' && <AgentManagement agents={agents} email={agentEmail} setEmail={setAgentEmail} phone={agentPhone} setPhone={setAgentPhone} onAdd={addAgent} onToggle={toggleAgent} busy={busy}/>}
              {role === 'admin' && page === 'tracking' && <LiveTracking orders={orders.filter(o => ['assigned','agent_en_route_pickup','picked_up','in_transit'].includes(o.status))} agents={agents} locations={locations}/>}
              {role === 'admin' && page === 'settings' && <SettingsPanel settings={settings} setSettings={setSettings} onSave={saveSettings} busy={busy}/>}
              {role === 'admin' && page === 'chat' && <AdminChatPanel messages={chatMessages} userId={session.user.id} selectedCustomer={chatRecipientId} setSelectedCustomer={setChatRecipientId} draft={chatDraft} setDraft={setChatDraft} onSend={sendChatMessage} busy={busy}/>}
              {role === 'agent' && page === 'overview' && <AgentJobs orders={orders} locations={locations} onStatus={updateAgentStatus} busy={busy}/>}
              {role === 'agent' && page === 'tracking' && <AgentTracking orders={orders} />}
            </div>
            <footer className="workspace-footer"><span>© {new Date().getFullYear()} YOYA Delivery</span><span><span className="online-dot"/> Connected to YOYA services</span></footer>
          </section>
        </div>
      )}
      {authOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setAuthOpen(false) }}><section className="auth-modal"><button className="modal-close" onClick={() => setAuthOpen(false)} aria-label="Close"><X size={18}/></button><span className="brand-symbol modal-brand">Y</span><span className="eyebrow-small">WELCOME TO YOYA</span><h2>{authMode === 'signup' ? 'Create your account' : 'Welcome back'}</h2><p>{authMode === 'signup' ? 'Sign up to arrange deliveries across town.' : 'Log in to your YOYA workspace.'}</p><form onSubmit={submitAuth}>{authMode === 'signup' && <label>Full name<input value={fullName} onChange={e => setFullName(e.target.value)} required autoComplete="name"/></label>}<label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email"/></label><label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}/></label>{error && <p className="auth-error">{error}</p>}{notice && <p className="auth-notice">{notice}</p>}<button className="btn-primary btn-wide" disabled={authBusy}>{authBusy ? 'Please wait…' : authMode === 'signup' ? 'Create account' : 'Log in'} <ArrowRight size={16}/></button></form><p className="auth-switch">{authMode === 'signup' ? 'Already have an account?' : 'New to YOYA?'} <button onClick={() => { setAuthMode(authMode === 'signup' ? 'signin' : 'signup'); setError(''); setNotice('') }}>{authMode === 'signup' ? 'Log in' : 'Create account'}</button></p></section></div>}
      {toast && <div className="toast"><CheckCircle2 size={16}/>{toast}</div>}
    </main>
  )
}

function Landing({ onLogin, onSignup }: { onLogin: () => void; onSignup: () => void }) {
  return <div className="landing-shell"><header className="landing-nav"><a className="brand-lockup" href="#home"><span className="brand-symbol">Y</span><span className="brand-word">YOYA<span>DELIVERY</span></span></a><nav><a href="#services">Services</a><a href="#process">How it works</a><a href="#about">About</a></nav><div><button className="btn-quiet" onClick={onLogin}>Log in</button><button className="btn-primary btn-small" onClick={onSignup}>Get started <ArrowRight size={15}/></button></div></header>
    <section className="landing-hero" id="home"><div className="hero-copy"><span className="eyebrow-small"><i/> LOCAL DELIVERY, MADE SIMPLE</span><h1>Anything you need.<br/><em>There when you need it.</em></h1><p>From important documents to everyday shopping, YOYA connects your pickup to the right destination with care, clarity and live delivery updates.</p><div className="hero-cta"><button className="btn-primary" onClick={onSignup}>Arrange a delivery <ArrowRight size={16}/></button><a className="btn-text" href="#process">See how it works <ChevronDown size={15}/></a></div><div className="hero-proof"><span><ShieldCheck size={16}/> Careful handling</span><span><Navigation size={16}/> GPS-powered routes</span><span><Activity size={16}/> Live progress</span></div></div><div className="hero-art"><div className="art-glow"/><div className="art-route"><span/><span/><span/></div><div className="art-pin art-pin-a"><MapPin/></div><div className="art-pin art-pin-b"><Package/></div><div className="art-card art-card-a"><span className="art-icon"><Bike/></span><span><b>On the move</b><small>YOYA delivery partner</small></span><i/></div><div className="art-card art-card-b"><span className="art-icon"><CheckCircle2/></span><span><b>Handled with care</b><small>Pickup to destination</small></span></div><div className="art-box"><Package size={76}/></div><div className="art-road"/></div></section>
    <section className="landing-band"><div><strong>One simple request.</strong><span>We coordinate the rest.</span></div><div><strong>Clear pricing.</strong><span>Know the fee before paying.</span></div><div><strong>Live visibility.</strong><span>Follow your delivery in progress.</span></div></section>
    <section className="landing-section" id="services"><div className="section-title"><span className="eyebrow-small">WHAT WE DELIVER</span><h2>One service. Many possibilities.</h2><p>Send the things that keep your day moving.</p></div><div className="category-cards">{categories.slice(0,5).map(({name,icon:Icon,detail})=><article key={name}><span><Icon size={22}/></span><h3>{name}</h3><p>{detail}</p></article>)}</div></section>
    <section className="process-section" id="process"><div className="section-title"><span className="eyebrow-small">HOW IT WORKS</span><h2>From your place to theirs.</h2></div><div className="process-grid"><article><b>01</b><span><LocateFixed/></span><h3>Share locations</h3><p>Use GPS to share where the item is and where it needs to go.</p></article><article><b>02</b><span><CircleDollarSign/></span><h3>Confirm your fee</h3><p>Review the road route, delivery price and bank transfer details.</p></article><article><b>03</b><span><Truck/></span><h3>Track the journey</h3><p>YOYA assigns a delivery agent and keeps you updated along the way.</p></article></div></section>
    <section className="landing-bottom" id="about"><div><span className="eyebrow-small">YOYA DELIVERY</span><h2>Good things should get there.</h2><p>Local delivery, made straightforward.</p></div><button className="btn-primary" onClick={onSignup}>Get started <ArrowRight size={16}/></button></section>
    <footer className="landing-footer"><a className="brand-lockup" href="#home"><span className="brand-symbol">Y</span><span className="brand-word">YOYA<span>DELIVERY</span></span></a><span>Delivery made simple.</span><span>© {new Date().getFullYear()} YOYA Delivery</span></footer></div>
}

function CustomerOverview({ orders, onNew, onOrders, onMarket, onLive, liveEnabled, busy }: any) {
  const active = orders.filter((o: Order) => !['delivered','cancelled'].includes(o.status))
  const categories = [
    { name: 'Food & meals', detail: 'Restaurant meals and snacks', icon: ShoppingBag },
    { name: 'Groceries', detail: 'Everyday essentials', icon: ShoppingBasket },
    { name: 'Fashion & items', detail: 'Clothing and accessories', icon: Package },
    { name: 'Perfume & beauty', detail: 'Personal care and gifts', icon: Store },
  ]
  return <>
    <div className="welcome-row"><div><span className="eyebrow-small">YOUR YOYA ACCOUNT</span><h2>Let's get it moving.</h2><p>Arrange a pickup, follow your deliveries and stay updated.</p></div><button className="btn-primary" onClick={onNew}><Plus size={17}/> New delivery</button></div>
    <div className="metric-grid three"><Metric icon={Package} label="Total deliveries" value={orders.length}/><Metric icon={Activity} label="In progress" value={active.length}/><Metric icon={CheckCircle2} label="Completed" value={orders.filter((o: Order)=>o.status==='delivered').length}/></div>
    <div className="section-row"><div><h3>Explore YOYA Market</h3><p>Discover food, essentials and local products. Shopping is coming soon.</p></div><button className="btn-link" onClick={onMarket}>Explore <ArrowRight size={15}/></button></div>
    <div className="market-preview-grid">{categories.map(({name,detail,icon:Icon})=><button key={name} className="market-preview-card" onClick={onMarket}><span><Icon size={21}/></span><b>{name}</b><small>{detail}</small><em>Coming soon</em></button>)}</div>
    <div className="section-row"><div><h3>Recent deliveries</h3><p>Your latest requests and updates.</p></div><button className="btn-link" onClick={onOrders}>View all <ArrowRight size={15}/></button></div>
    {orders.length ? <div className="order-cards">{orders.slice(0,4).map((o:Order)=><OrderCard key={o.id} order={o} role="customer" onLive={onLive} liveEnabled={liveEnabled} busy={busy}/>)}</div> : <EmptyState icon={Package} title="No deliveries yet" text="Your delivery requests will appear here." action="Create your first delivery" onClick={onNew}/>}
  </>
}
function ChatPanel({messages,userId,draft,setDraft,onSend,onShareLocation,busy}:any) {
  return <section className="chat-panel panel-card">
    <div className="panel-heading"><div><span className="eyebrow-small">YOYA CUSTOMER SUPPORT</span><h2>Chat with our team</h2><p>Ask questions, share delivery details or send your current GPS location.</p></div><span className="panel-icon"><MessageCircle/></span></div>
    <div className="chat-thread">{messages.map((m:any)=><article key={m.id} className={m.sender_id===userId?'chat-message own':'chat-message'}><span className="chat-sender">{m.sender_role==='admin'?'YOYA Support':'You'}</span>{m.message_type==='location'?<div className="chat-location"><MapPin size={17}/><span><b>GPS location shared</b><small>{Number(m.latitude).toFixed(5)}, {Number(m.longitude).toFixed(5)} · ±{Math.round(m.location_accuracy_m||0)}m</small><a href={mapUrl(m.latitude,m.longitude)} target="_blank" rel="noreferrer">Open location <ExternalLink size={12}/></a></span></div>:<p>{m.body}</p>}<time>{formatDate(m.created_at)}</time></article>)}
      {!messages.length&&<EmptyState icon={MessageCircle} title="Start a conversation" text="Your messages to YOYA support will appear here."/>}
    </div>
    <div className="chat-actions"><button className="btn-outline" type="button" onClick={onShareLocation} disabled={busy==='chat-location'}><MapPin size={15}/>{busy==='chat-location'?'Getting GPS…':'Share GPS location'}</button><form onSubmit={onSend}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Write a message to YOYA…" maxLength={2000}/><button className="btn-primary" disabled={busy==='chat-send'||!draft.trim()}><Send size={15}/> Send</button></form></div>
  </section>
}
function AdminChatPanel({messages,userId,selectedCustomer,setSelectedCustomer,draft,setDraft,onSend,busy}:any) {
  const customerIds=[...new Set(messages.map((m:any)=>m.customer_id))]
  const current=messages.filter((m:any)=>m.customer_id===selectedCustomer)
  return <section className="chat-panel panel-card"><div className="panel-heading"><div><span className="eyebrow-small">CUSTOMER COMMUNICATIONS</span><h2>Support inbox</h2><p>Read customer messages and GPS shares, then reply from YOYA.</p></div><span className="panel-icon"><MessageCircle/></span></div>
    <div className="admin-chat-layout"><aside className="chat-customers"><b>Conversations</b>{customerIds.map((id:any)=><button key={id} className={selectedCustomer===id?'active':''} onClick={()=>setSelectedCustomer(id)}><UserCircle size={16}/><span>Customer {shortId(id)}</span><small>{messages.filter((m:any)=>m.customer_id===id).length} messages</small></button>)}</aside>
      <div className="admin-chat-main">{selectedCustomer?<><div className="chat-thread">{current.map((m:any)=><article key={m.id} className={m.sender_role==='admin'?'chat-message own':'chat-message'}><span className="chat-sender">{m.sender_role==='admin'?'YOYA Support':'Customer '+shortId(m.customer_id)}</span>{m.message_type==='location'?<div className="chat-location"><MapPin size={17}/><span><b>Customer GPS location</b><small>{Number(m.latitude).toFixed(5)}, {Number(m.longitude).toFixed(5)}</small><a href={mapUrl(m.latitude,m.longitude)} target="_blank" rel="noreferrer">Open map <ExternalLink size={12}/></a></span></div>:<p>{m.body}</p>}<time>{formatDate(m.created_at)}</time></article>)}</div><form className="admin-chat-compose" onSubmit={onSend}><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Reply to customer…" maxLength={2000}/><button className="btn-primary" disabled={busy==='chat-send'||!draft.trim()}><Send size={15}/> Reply</button></form></>:<EmptyState icon={MessageCircle} title="Choose a conversation" text="Customer messages and shared locations will appear here."/>}</div>
    </div>
  </section>
}
function AccountPanel({name,email,role,onSignOut}:any) {
  return <section className="panel-card account-panel"><div className="panel-heading"><div><span className="eyebrow-small">ACCOUNT DETAILS</span><h2>Your profile</h2><p>Your registered details are protected and cannot be edited here.</p></div><span className="panel-icon"><UserCircle/></span></div>
    <div className="account-identity"><span className="account-avatar">{(name||'Y').slice(0,1).toUpperCase()}</span><div><b>{name}</b><small>YOYA customer</small></div></div>
    <div className="account-fields"><label>Full name <span>Read only</span><div><UserCircle size={16}/><b>{name||'Not available'}</b><LockIcon/></div></label><label>Email address <span>Read only</span><div><MessageCircle size={16}/><b>{email||'Not available'}</b><LockIcon/></div></label></div>
    <button className="btn-outline account-signout" onClick={onSignOut}><LogOut size={16}/> Sign out</button>
  </section>
}
function LockIcon(){return <span className="lock-mark">LOCKED</span>}
function MarketComingSoon({onDelivery}:any) {
  return <section className="market-coming panel-card"><span className="market-coming-icon"><Store size={28}/></span><span className="eyebrow-small">YOYA MARKET</span><h2>A new way to shop locally.</h2><p>Food, groceries, fashion, perfume and everyday products from local businesses — delivered to your door.</p><div className="market-category-list"><span>Food & meals</span><span>Groceries</span><span>Fashion & accessories</span><span>Perfume & beauty</span><span>Home & lifestyle</span></div><div className="market-coming-badge">COMING SOON</div><button className="btn-primary" onClick={onDelivery}>Need something delivered today? <ArrowRight size={15}/></button></section>
}

function Metric({icon:Icon,label,value}:any){return <div className="metric-card"><span><Icon size={18}/></span><div><small>{label}</small><strong>{value ?? '—'}</strong></div></div>}
function EmptyState({icon:Icon,title,text,action,onClick}:any){return <div className="empty-state"><span><Icon size={25}/></span><h3>{title}</h3><p>{text}</p>{action&&<button className="btn-primary btn-small" onClick={onClick}>{action} <ArrowRight size={14}/></button>}</div>}
function LocationPicker({title,description,point,onClick,busy}:any){return <div className={point?'location-picker captured':'location-picker'}><div className="location-top"><span className="location-pin"><MapPin size={18}/></span><div><b>{title}</b><small>{description}</small></div></div>{point?<div className="location-coords"><CheckCircle2 size={15}/> {pointText(point.lat,point.lng)} <small>±{Math.round(point.accuracy || 0)}m</small></div>:<div className="location-empty">GPS location not shared yet</div>}<button type="button" className="btn-outline btn-wide" onClick={onClick} disabled={busy}><LocateFixed size={16}/>{busy?'Detecting location…':point?'Update location':'Share current location'}</button></div>}
function BankDetails({payment}:any){return <div className="bank-details"><div className="bank-title"><Wallet size={17}/> Bank transfer details</div><div><small>Bank</small><b>{payment?.bank_name || 'Not configured'}</b></div><div><small>Account name</small><b>{payment?.account_name || 'Not configured'}</b></div><div><small>Account number</small><b className="account-number">{payment?.account_number || 'Not configured'}</b></div><div className="bank-amount"><small>Exact amount to pay</small><strong>{money(payment?.amount_etb)}</strong></div></div>}
function OrderList({orders,role,onUpload,busy,onLive,liveEnabled}:any){return <><div className="section-row"><div><h2>Delivery history</h2><p>Payment, assignment and delivery progress.</p></div></div>{orders.length?<div className="order-cards">{orders.map((o:Order)=><OrderCard key={o.id} order={o} role={role} onUpload={onUpload} busy={busy} onLive={onLive} liveEnabled={liveEnabled}/>)}</div>:<EmptyState icon={Package} title="No matching deliveries" text="New requests will show here once you create them."/>}</>}
function OrderCard({order:o,role,onUpload,busy,onLive,liveEnabled}:any){return <article className="order-card"><div className="order-head"><div><span className="order-ref">YOYA · #{shortId(o.id)}</span><h3>{o.item_description}</h3><small>{o.category} · {formatDate(o.created_at)}</small></div><Status value={o.status}/></div><div className="order-route"><div><i className="route-dot pickup-dot"/><span><small>PICKUP</small><b>{pointText(o.pickup_lat,o.pickup_lng)}</b><a href={mapUrl(o.pickup_lat,o.pickup_lng)} target="_blank" rel="noreferrer">Open map <ExternalLink size={11}/></a></span></div><div className="route-divider"/><div><i className="route-dot destination-dot"/><span><small>DESTINATION</small><b>{pointText(o.destination_lat,o.destination_lng)}</b><a href={mapUrl(o.destination_lat,o.destination_lng)} target="_blank" rel="noreferrer">Open map <ExternalLink size={11}/></a></span></div></div><div className="order-meta"><span><Route size={14}/>{(o.route_distance_m/1000).toFixed(1)} km</span><span><Clock3 size={14}/>{Math.max(1,Math.round(o.route_duration_s/60))} min route</span><strong>{money(o.total_price_etb)}</strong></div>{role==='customer'&&<div className="order-actions">{['awaiting_payment','payment_rejected'].includes(o.status)&&<label className="upload-control"><input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>onUpload(o,e.target.files?.[0])}/><Upload size={15}/>{busy==='receipt-'+o.id?'Uploading…':'Upload payment receipt'}</label>}{o.payment_status==='submitted'&&<span className="soft-state"><Clock3 size={14}/> Receipt under review</span>}{['assigned','agent_en_route_pickup','picked_up','in_transit'].includes(o.status)&&<button className="btn-outline btn-small" onClick={()=>onLive(o,!liveEnabled?.[o.id])}>{liveEnabled?.[o.id]?'Stop live location':'Share live location'} <Navigation size={14}/></button>}</div>}</article>}
function Status({value}:any){const tone=value==='delivered'?'green':value==='cancelled'||value==='payment_rejected'?'red':value==='in_transit'||value==='agent_en_route_pickup'?'blue':'amber';return <span className={'status-pill '+tone}>{statusLabel[value]||value}</span>}
function AdminOverview({stats,orders,agents,onNavigate}:any){const pending=orders.filter((o:Order)=>o.payment_status==='submitted');const waiting=orders.filter((o:Order)=>o.payment_status==='approved'&&['paid','assigned'].includes(o.status));return <><div className="welcome-row"><div><span className="eyebrow-small">OPERATIONS OVERVIEW</span><h2>Keep every delivery moving.</h2><p>Review incoming requests, payments, assignments and field activity.</p></div><button className="btn-outline" onClick={()=>onNavigate('orders')}><ClipboardList size={16}/> Manage deliveries</button></div><div className="metric-grid"><Metric icon={Users} label="Registered customers" value={stats?.total_users ?? '—'}/><Metric icon={Bike} label="Active agents" value={stats?.total_agents ?? agents.filter((a:Agent)=>a.active).length}/><Metric icon={Package} label="Total deliveries" value={stats?.total_deliveries ?? orders.length}/><Metric icon={Wallet} label="Payments to review" value={pending.length}/></div><div className="admin-shortcuts"><button onClick={()=>onNavigate('payments')}><span><Wallet/></span><b>Review payments</b><small>{pending.length} awaiting review</small><ArrowRight/></button><button onClick={()=>onNavigate('orders')}><span><UserPlus/></span><b>Assign deliveries</b><small>{waiting.length} ready for assignment</small><ArrowRight/></button><button onClick={()=>onNavigate('tracking')}><span><Navigation/></span><b>Live tracking</b><small>Monitor active agent routes</small><ArrowRight/></button><button onClick={()=>onNavigate('settings')}><span><Settings/></span><b>Pricing & bank</b><small>Configure customer checkout</small><ArrowRight/></button></div><div className="section-row"><div><h3>Latest delivery requests</h3><p>Most recent customer activity.</p></div><button className="btn-link" onClick={()=>onNavigate('orders')}>All deliveries <ArrowRight size={14}/></button></div>{orders.length?<div className="table-wrap"><table><thead><tr><th>Reference</th><th>Item</th><th>Payment</th><th>Delivery status</th><th>Fee</th></tr></thead><tbody>{orders.slice(0,6).map((o:Order)=><tr key={o.id}><td>#{shortId(o.id)}</td><td>{o.item_description}</td><td><Status value={o.payment_status==='approved'?'paid':o.payment_status==='submitted'?'payment_submitted':o.payment_status}/></td><td><Status value={o.status}/></td><td>{money(o.total_price_etb)}</td></tr>)}</tbody></table></div>:<EmptyState icon={Package} title="No requests yet" text="Customer delivery requests will appear here."/>}</>}
function AdminOrders({orders,agents,selectedAgent,setSelectedAgent,onAssign,busy,search,setSearch,filter,setFilter}:any){return <><div className="section-row"><div><h2>Delivery operations</h2><p>Review all orders and assign paid requests to agents.</p></div></div><div className="toolbar"><label className="search-box"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search reference or item"/></label><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All statuses</option><option value="submitted">Payment submitted</option><option value="paid">Paid</option><option value="assigned">Assigned</option><option value="in_transit">In transit</option><option value="delivered">Delivered</option></select></div>{orders.length?<div className="order-cards">{orders.map((o:Order)=><article className="order-card admin-order" key={o.id}><div className="order-head"><div><span className="order-ref">#{shortId(o.id)} · {o.category}</span><h3>{o.item_description}</h3><small>{formatDate(o.created_at)} · Customer {shortId(o.customer_id)}</small></div><Status value={o.status}/></div><div className="order-route"><div><i className="route-dot pickup-dot"/><span><small>PICKUP</small><b>{pointText(o.pickup_lat,o.pickup_lng)}</b><a href={mapUrl(o.pickup_lat,o.pickup_lng)} target="_blank" rel="noreferrer">Open map <ExternalLink size={11}/></a></span></div><div className="route-divider"/><div><i className="route-dot destination-dot"/><span><small>DESTINATION</small><b>{pointText(o.destination_lat,o.destination_lng)}</b><a href={mapUrl(o.destination_lat,o.destination_lng)} target="_blank" rel="noreferrer">Open map <ExternalLink size={11}/></a></span></div></div><div className="order-meta"><span><Route size={14}/>{(o.route_distance_m/1000).toFixed(1)} km</span><span><Wallet size={14}/>{money(o.total_price_etb)}</span><span><Status value={o.payment_status==='approved'?'paid':o.payment_status}/></span></div>{o.payment_status==='approved'&&['paid','assigned'].includes(o.status)&&<div className="assign-row"><select value={selectedAgent[o.id]||o.assigned_agent_id||''} onChange={e=>setSelectedAgent((v:any)=>({...v,[o.id]:e.target.value}))}><option value="">Choose an active agent</option>{agents.filter((a:Agent)=>a.active).map((a:Agent)=><option key={a.user_id} value={a.user_id}>{a.display_name||shortId(a.user_id)}</option>)}</select><button className="btn-primary btn-small" disabled={busy==='assign-'+o.id} onClick={()=>onAssign(o)}><UserPlus size={14}/>{busy==='assign-'+o.id?'Assigning…':'Assign agent'}</button></div>}</article>)}</div>:<EmptyState icon={Package} title="No deliveries found" text="Try another filter or wait for new requests."/>}</>}
function PaymentReview({orders,notes,setNotes,onOpen,onReview,busy}:any){return <><div className="section-row"><div><h2>Payment verification</h2><p>Open each receipt and compare it with the actual bank transaction before approval.</p></div><span className="count-pill">{orders.length} pending</span></div>{orders.length?<div className="order-cards">{orders.map((o:Order)=><article className="order-card" key={o.id}><div className="order-head"><div><span className="order-ref">PAYMENT · #{shortId(o.id)}</span><h3>{o.item_description}</h3><small>{formatDate(o.created_at)} · Customer {shortId(o.customer_id)}</small></div><strong className="price-large">{money(o.total_price_etb)}</strong></div><div className="review-file"><FileText size={19}/><span><b>Payment receipt uploaded</b><small>Private customer upload</small></span><button className="btn-outline btn-small" onClick={()=>onOpen(o)} disabled={busy==='view-'+o.id}><Eye size={14}/> View receipt</button></div><textarea value={notes[o.id]||''} onChange={e=>setNotes((v:any)=>({...v,[o.id]:e.target.value}))} placeholder="Optional review note (required if rejecting)" rows={2}/><div className="review-actions"><button className="btn-danger" disabled={busy==='review-'+o.id||!notes[o.id]?.trim()} onClick={()=>onReview(o,false)}><X size={15}/> Reject receipt</button><button className="btn-primary" disabled={busy==='review-'+o.id} onClick={()=>onReview(o,true)}><Check size={15}/> Approve verified payment</button></div></article>)}</div>:<EmptyState icon={CheckCircle2} title="No payments waiting" text="New uploaded receipts will appear here for review."/>}</>}
function AgentManagement({agents,email,setEmail,phone,setPhone,onAdd,onToggle,busy}:any){return <><div className="section-row"><div><h2>Delivery agents</h2><p>Add existing YOYA accounts as agents and control their access.</p></div></div><form className="panel-card add-agent-form" onSubmit={onAdd}><div><span className="eyebrow-small">ADD AN AGENT</span><h3>Register an existing account</h3><p>The person must create a YOYA login first. Then add their registered email here.</p></div><label>Agent email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="agent@example.com"/></label><label>Phone number<input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+251..."/></label><button className="btn-primary" disabled={busy==='agent'}><UserPlus size={15}/> Add agent</button></form><div className="agent-list">{agents.length?agents.map((a:Agent)=><div className="agent-row" key={a.user_id}><span className="agent-avatar"><Bike/></span><span className="agent-details"><b>{a.display_name||'YOYA agent'}</b><small>{a.phone||'No phone added'} · {shortId(a.user_id)}</small></span><Status value={a.active?'delivered':'cancelled'}/><button className="btn-outline btn-small" disabled={busy==='agent-'+a.user_id} onClick={()=>onToggle(a)}>{a.active?'Deactivate':'Activate'}</button></div>):<EmptyState icon={Users} title="No agents registered" text="Add an existing account to enable assignments."/>}</div></>}
function LiveTracking({orders,agents,locations}:any){return <><div className="section-row"><div><h2>Live field monitoring</h2><p>Current GPS updates from agents and customers who have enabled sharing.</p></div><span className="count-pill">{orders.length} active jobs</span></div>{orders.length?<div className="tracking-grid">{orders.map((o:Order)=>{const loc=locations[o.id]||{};const agent=agents.find((a:Agent)=>a.user_id===o.assigned_agent_id);return <article className="tracking-card" key={o.id}><div className="tracking-head"><span className="agent-avatar"><Bike/></span><span><b>{agent?.display_name||'Assigned agent'}</b><small>Order #{shortId(o.id)}</small></span><Status value={o.status}/></div><div className="tracking-coords"><div><small>AGENT GPS</small><b>{loc.agent?pointText(loc.agent.lat,loc.agent.lng):'Waiting for GPS update'}</b>{loc.agent&&<a href={mapUrl(loc.agent.lat,loc.agent.lng)} target="_blank" rel="noreferrer">Locate agent <ExternalLink size={11}/></a>}</div><div><small>CUSTOMER LIVE GPS</small><b>{loc.customer?.sharing?pointText(loc.customer.lat,loc.customer.lng):'Not sharing live location'}</b>{loc.customer?.sharing&&<a href={mapUrl(loc.customer.lat,loc.customer.lng)} target="_blank" rel="noreferrer">Locate customer <ExternalLink size={11}/></a>}</div></div><iframe className="live-map-frame" title={`Live map for delivery ${shortId(o.id)}`} loading="lazy" src={`https://maps.google.com/maps?q=${loc.agent?.lat??o.pickup_lat},${loc.agent?.lng??o.pickup_lng}&z=15&output=embed`}/><a className="btn-outline btn-wide" href={directionsUrl(o)} target="_blank" rel="noreferrer"><Route size={15}/> Open planned route in Maps</a><p className="tracking-footnote">Last agent update: {loc.agent?formatDate(loc.agent.updated_at):'Not received yet'}</p></article>})}</div>:<EmptyState icon={Navigation} title="No active deliveries" text="Agent locations will appear here after paid orders are assigned and agents start their jobs."/>}</>}
function SettingsPanel({settings,setSettings,onSave,busy}:any){const change=(key:string,value:any)=>setSettings((v:any)=>({...v,[key]:value}));return <section className="panel-card settings-panel"><div className="panel-heading"><div><span className="eyebrow-small">CHECKOUT CONFIGURATION</span><h2>Pricing & payment account</h2><p>Customers see these details after the route quote is calculated.</p></div><span className="panel-icon"><Settings/></span></div><form onSubmit={onSave}><div className="form-grid"><label>Base delivery fee (ETB)<input type="number" min="0" step="0.01" value={settings.base_fee_etb??''} onChange={e=>change('base_fee_etb',e.target.value===''?null:Number(e.target.value))} required/></label><label>Price per kilometre (ETB)<input type="number" min="0" step="0.01" value={settings.rate_per_km_etb??''} onChange={e=>change('rate_per_km_etb',e.target.value===''?null:Number(e.target.value))} required/></label><label>Bank name<input value={settings.bank_name||''} onChange={e=>change('bank_name',e.target.value)} required placeholder="Bank of..."/></label><label>Account holder name<input value={settings.account_name||''} onChange={e=>change('account_name',e.target.value)} required/></label><label className="full-field">Account number<input value={settings.account_number||''} onChange={e=>change('account_number',e.target.value)} required/></label></div><div className="notice-line"><AlertTriangle size={15}/> Pricing and bank details are not configured yet. Customers cannot create paid delivery requests until all fields are saved.</div><button className="btn-primary" disabled={busy==='settings'}><Check size={15}/> Save checkout settings</button></form></section>}
function AgentJobs({orders,locations,onStatus,busy}:any){const active=orders.filter((o:Order)=>!['delivered','cancelled'].includes(o.status));return <><div className="welcome-row"><div><span className="eyebrow-small">YOUR ASSIGNED WORK</span><h2>Every delivery, one at a time.</h2><p>Only jobs assigned by YOYA admin appear here.</p></div><span className="secure-pill"><Navigation size={14}/> GPS sharing while active</span></div>{active.length?<div className="order-cards">{active.map((o:Order)=>{const next=o.status==='assigned'?'agent_en_route_pickup':o.status==='agent_en_route_pickup'?'picked_up':o.status==='picked_up'?'in_transit':o.status==='in_transit'?'delivered':null;const label=o.status==='assigned'?'Start · heading to pickup':o.status==='agent_en_route_pickup'?'Confirm item collected':o.status==='picked_up'?'Start delivery to recipient':o.status==='in_transit'?'Mark as delivered':'Completed';return <article className="order-card agent-job" key={o.id}><div className="order-head"><div><span className="order-ref">ASSIGNED JOB · #{shortId(o.id)}</span><h3>{o.item_description}</h3><small>{o.category} · {formatDate(o.created_at)}</small></div><Status value={o.status}/></div><div className="order-route"><div><i className="route-dot pickup-dot"/><span><small>PICKUP</small><b>{pointText(o.pickup_lat,o.pickup_lng)}</b><a href={mapUrl(o.pickup_lat,o.pickup_lng)} target="_blank" rel="noreferrer">Open pickup map <ExternalLink size={11}/></a></span></div><div className="route-divider"/><div><i className="route-dot destination-dot"/><span><small>DESTINATION</small><b>{pointText(o.destination_lat,o.destination_lng)}</b><a href={mapUrl(o.destination_lat,o.destination_lng)} target="_blank" rel="noreferrer">Open destination map <ExternalLink size={11}/></a></span></div></div><div className="agent-job-bottom"><span>{(o.route_distance_m/1000).toFixed(1)} km · approx {Math.round(o.route_duration_s/60)} min route</span><a className="btn-outline btn-small" href={directionsUrl(o)} target="_blank" rel="noreferrer"><Route size={14}/> Navigate</a></div>{locations?.[o.id]?.customer?.sharing&&<div className="recipient-live"><span className="online-dot"/><span><b>Recipient live location</b><small>{pointText(locations[o.id].customer.lat,locations[o.id].customer.lng)}</small></span><a href={mapUrl(locations[o.id].customer.lat,locations[o.id].customer.lng)} target="_blank" rel="noreferrer">Open map <ExternalLink size={11}/></a></div>}{next&&<button className="btn-primary btn-wide" disabled={busy==='status-'+o.id} onClick={()=>onStatus(o,next)}>{label} <ArrowRight size={15}/></button>}</article>})}</div>:<EmptyState icon={Bike} title="No assigned jobs" text="Your admin will send delivery jobs here when they are ready."/>}</>}
function AgentTracking({orders}:any){const active=orders.filter((o:Order)=>['assigned','agent_en_route_pickup','picked_up','in_transit'].includes(o.status));return <section className="panel-card"><div className="panel-heading"><div><span className="eyebrow-small">GPS STATUS</span><h2>Live location sharing</h2><p>Your location is shared with YOYA admin and the customer during active assigned deliveries.</p></div><span className="panel-icon"><Navigation/></span></div>{active.length?<><div className="tracking-active"><span className="online-dot"/> GPS tracking is active for {active.length} assigned delivery{active.length===1?'':'ies'}.</div><p className="muted-copy">Keep location permission enabled and leave this page open during the delivery. Mobile browsers may pause location updates when the app is closed or the phone is in battery-saving mode.</p>{active.map((o:Order)=><div className="agent-mini-job" key={o.id}><b>#{shortId(o.id)} · {o.item_description}</b><a href={directionsUrl(o)} target="_blank" rel="noreferrer">Open navigation <ExternalLink size={13}/></a></div>)}</>:<EmptyState icon={MapPin} title="No active route" text="Location sharing starts when an assigned job becomes active."/>}</section>}
export default App
