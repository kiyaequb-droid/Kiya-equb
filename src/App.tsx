import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Activity, ArrowLeft, ArrowRight, Bike, Check, CheckCircle2, ChevronDown, CircleDollarSign,
  Clock3, FileText, LayoutDashboard, Phone, LogOut, MapPin, Menu, Package, Plus, RefreshCw, Route,
  Settings, ShieldCheck, ShoppingBag, ShoppingBasket, Truck, Upload, UserPlus, Users, Wallet,
  X, Navigation, AlertTriangle, ExternalLink, Eye, Search, ClipboardList, MessageCircle, Send, UserCircle, Store, Languages
} from 'lucide-react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabaseClient'

type Role = 'customer' | 'admin' | 'agent'
type Point = { lat: number; lng: number; accuracy?: number }

// YOYA's fixed office pin, decoded from Plus Code J6PQ+G9G in Bule Hora.
// The admin computer does not need GPS; all initial quotation routes start here.
const YOYA_OFFICE_POINT: Point = { lat: 5.636375, lng: 38.238515625 }
type Order = {
  id: string; customer_id: string; category: string; item_description: string; recipient_name?: string | null;
  recipient_phone?: string | null; pickup_note?: string | null; recipient_note?: string | null; pickup_lat: number; pickup_lng: number; destination_lat: number;
  destination_lng: number; route_distance_m: number; route_duration_s: number; total_price_etb: number;
  status: string; payment_status: string; payment_receipt_path?: string | null; assigned_agent_id?: string | null;
  created_at: string; route_geometry?: any; payment_review_note?: string | null; product_price_etb?: number; product_balance_due_etb?: number; balance_payment_status?: string; balance_payment_receipt_path?: string | null; balance_payment_review_note?: string | null
}
type Agent = { user_id: string; display_name: string | null; phone: string | null; active: boolean }
type Settings = { base_fee_etb: number | null; rate_per_km_etb: number | null; bank_name: string | null; account_name: string | null; account_number: string | null }
type Stats = { total_users: number; total_agents: number; total_deliveries: number; awaiting_payment: number; awaiting_assignment: number; active_deliveries: number; completed_deliveries: number }

const statusLabel: Record<string, string> = {
  submitted: 'Request submitted', quote_sent: 'Quotation sent', accepted: 'Quotation accepted',
  awaiting_payment: 'Awaiting payment', payment_submitted: 'Payment under review', payment_rejected: 'Payment rejected',
  paid: 'Initial 50% approved', balance_submitted: 'Final 50% · awaiting review', assigned: 'Agent assigned', agent_en_route_pickup: 'Agent heading to pickup',
  picked_up: 'Item collected', in_transit: 'On the way', delivered: 'Delivered', cancelled: 'Cancelled'
}
const money = (n: number | null | undefined) => n == null ? 'Not set' : new Intl.NumberFormat('en-ET', { maximumFractionDigits: 2 }).format(n) + ' ETB'
const shortId = (id: string) => id.slice(0, 8).toUpperCase()
const pointText = (lat: number, lng: number) => lat.toFixed(5) + ', ' + lng.toFixed(5)
const mapUrl = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
const directionsUrl = (a: Order) => `https://www.google.com/maps/dir/?api=1&origin=${a.pickup_lat},${a.pickup_lng}&destination=${a.destination_lat},${a.destination_lng}&travelmode=driving`

function getPosition(): Promise<Point> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error('Location is not available in this browser. Please open YOYA in Chrome on HTTPS and allow location access.'))
    const read = (highAccuracy: boolean, timeout: number, maximumAge: number) => navigator.geolocation.getCurrentPosition(
      p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
      e => {
        if (highAccuracy) return reject(new Error(e.code === 1 ? 'Location permission is blocked. Allow location access for your browser, then try again.' : e.code === 2 ? 'Your phone could not find a location. Turn on Location/GPS and try near a window or outdoors.' : 'Location is taking too long. Turn on phone Location, disable battery saver temporarily, and try again.'))
        if (e.code === 1) return reject(new Error('Location permission is blocked. Allow location access for your browser, then try again.'))
        read(true, 60000, 30000)
      },
      { enableHighAccuracy: highAccuracy, timeout, maximumAge }
    )
    read(false, 18000, 300000)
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
  const [language,setLanguage]=useState<'en'|'am'|'om'>(()=>(localStorage.getItem('yoya-language') as 'en'|'am'|'om')||'en')
  const [languageReady,setLanguageReady]=useState(false)
  const [customerPhone,setCustomerPhone]=useState('')
  const [pickupInstructions,setPickupInstructions]=useState('')
  const [recipientDirections,setRecipientDirections]=useState('')
  const [recipientPoint,setRecipientPoint]=useState<Point|null>(null)
  const [showSellerPhone,setShowSellerPhone]=useState(false)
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
  const [category, setCategory] = useState('Food')
  const [serviceType, setServiceType] = useState<'buy_and_deliver'|'collect_and_deliver'|'express_city_to_city'>('buy_and_deliver')
  const [sellerPhone, setSellerPhone] = useState('')
  const [sellerName, setSellerName] = useState('')
  const [originCity, setOriginCity] = useState('')
  const [destinationCity, setDestinationCity] = useState('')
  const [serviceRequests, setServiceRequests] = useState<any[]>([])
  const [description, setDescription] = useState('')
  const [recipientName, setRecipientName] = useState('')
  const [recipientPhone, setRecipientPhone] = useState('')
    const [orderResult, setOrderResult] = useState<any>(null)
  const [agentEmail, setAgentEmail] = useState('')
  const [agentPhone, setAgentPhone] = useState('')
  const [selectedAgent, setSelectedAgent] = useState<Record<string, string>>({})
  const [reviewNotes, setReviewNotes] = useState<Record<string, string>>({})
  const [profileName, setProfileName] = useState('')
  const [chatMessages, setChatMessages] = useState<any[]>([])
  const [chatDraft, setChatDraft] = useState('')
  const [chatImageFile, setChatImageFile] = useState<File | null>(null)
  const [chatRecipientId, setChatRecipientId] = useState('')
  const [receiptPreview, setReceiptPreview] = useState<{url:string;title:string;isPdf:boolean}|null>(null)
  const [liveEnabled, setLiveEnabled] = useState<Record<string, boolean>>({})
  const customerWatchers = useRef<Record<string, number>>({})

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(''), 4200) }
  useEffect(()=>{localStorage.setItem('yoya-language',language);if(languageReady&&session?.user.id)supabase.from('profiles').update({language}).eq('id',session.user.id).then(({error})=>{if(error)notify('Could not save your language preference.')})},[language,languageReady,session?.user.id])
  useEffect(()=>{
    const translations:Record<string,{am:string;om:string}>={
      'Overview':{am:'አጠቃላይ እይታ',om:'Cuunfaa'},'Request submitted':{am:'ጥያቄ ተልኳል',om:'Gaaffiin ergame'},'Item price':{am:'የዕቃ ዋጋ',om:'Gatii meeshaa'},'Your 50% share':{am:'የእርስዎ 50% ድርሻ',om:'Qooda 50% keessan'},'Delivery':{am:'ማድረስ',om:'Geejjiba'},'Total due':{am:'ጠቅላላ የሚከፈል',om:'Waliigala kaffalamu'},'Accept quotation':{am:'የዋጋ ጥቅሱን ተቀበል',om:'Tilmaama gatii fudhadhu'},'YOYA covers the other 50% of the item price for Buy & Deliver requests.':{am:'በግዛ እና አድርስ ጥያቄዎች የዕቃውን ቀሪ 50% YOYA ይሸፍናል።',om:'Gaaffii Bitiitii geessi keessatti YOYA gatii meeshaa keessaa 50% hafe ni kaffala.'},'Quotation sent':{am:'የዋጋ ጥቅስ ተልኳል',om:'Tilmaamni gatii ergame'},'Quotation accepted':{am:'የዋጋ ጥቅሱ ተቀባይነት አግኝቷል',om:'Tilmaamni gatii fudhatame'},'submitted':{am:'ተልኳል',om:'Ergame'},'accepted':{am:'ተቀባይነት አግኝቷል',om:'Fudhatame'},'quote_sent':{am:'የዋጋ ጥቅስ ተልኳል',om:'Tilmaamni gatii ergame'},'buy and deliver':{am:'ግዛ እና አድርስ',om:'Bitiitii geessi'},'collect and deliver':{am:'ውሰድ እና አድርስ',om:'Fudhuutii geessi'},'express city to city':{am:'ከከተማ ወደ ከተማ',om:'Magaalaa irraa gara magaalaatti'},'You accepted the quotation. YOYA will send payment instructions in Chat.':{am:'የዋጋ ጥቅሱን ተቀብለዋል። YOYA የክፍያ መመሪያዎችን በውይይት ይልካል።',om:'Tilmaama gatii fudhatteetta. YOYA qajeelfama kaffaltii Chat keessatti isiniif erga.'},'YOYA is reviewing your request. Your quotation will appear here and in Chat.':{am:'YOYA ጥያቄዎን እየገመገመ ነው። የዋጋ ጥቅሱ እዚህ እና በውይይት ይታያል።',om:'YOYA gaaffii kee qorachaa jira. Tilmaamni gatii asii fi Chat keessatti ni mul’ata.'},'All deliveries':{am:'ሁሉም አቅርቦቶች',om:'Geejjiba hunda'},'Service requests':{am:'የአገልግሎት ጥያቄዎች',om:'Gaaffii tajaajilaa'},'Payment review':{am:'የክፍያ ማረጋገጫ',om:'Mirkaneessa kaffaltii'},'Agents':{am:'ወኪሎች',om:'Ergamtoota'},'Live tracking':{am:'ቀጥታ ክትትል',om:'Hordoffii kallattii'},'Support inbox':{am:'የድጋፍ መልዕክቶች',om:'Ergaa deeggarsaa'},'Pricing & bank':{am:'ዋጋ እና ባንክ',om:'Gatii fi baankii'},'My assigned jobs':{am:'የተመደቡልኝ ሥራዎች',om:'Hojii natti ramadame'},'Location sharing':{am:'አካባቢ ማጋራት',om:'Bakka qooduu'},'Deliveries':{am:'አቅርቦቶች',om:'Geejjiba'},'Chat with YOYA':{am:'ከYOYA ጋር ይወያዩ',om:'YOYA waliin haasa’i'},'Account':{am:'መለያ',om:'Herrega'},'Market':{am:'ገበያ',om:'Gabaa'},'Language':{am:'ቋንቋ',om:'Afaan'},'Sign out':{am:'ውጣ',om:'Ba’i'},'Secure workspace':{am:'ደህንነቱ የተጠበቀ መድረክ',om:'Iddoo hojii nageenya qabu'},'What can we help you with?':{am:'በምን ልንረዳዎ?',om:'Maalin isin gargaaruu dandeenya?'},'Buy & deliver':{am:'ግዛ እና አድርስ',om:'Bitiitii geessi'},'Collect & deliver':{am:'ውሰድ እና አድርስ',om:'Fudhuutii geessi'},'Express city-to-city':{am:'ፈጣን ከከተማ ወደ ከተማ',om:'Magaalaa irraa gara magaalaatti saffisaa'},'What do you need?':{am:'ምን ይፈልጋሉ?',om:'Maal barbaaddu?'},'Describe the item or product':{am:'ዕቃውን ወይም ምርቱን ይግለጹ',om:'Meeshaa ykn oomisha ibsi'},'Recipient name':{am:'የተቀባይ ስም',om:'Maqaa fudhataa'},'Recipient phone':{am:'የተቀባይ ስልክ',om:'Bilbila fudhataa'},'Customer phone':{am:'የደንበኛ ስልክ',om:'Bilbila maamilaa'},'Seller / pickup person':{am:'ሻጭ / ዕቃው ያለበት ሰው',om:'Gurguraa / nama meeshaan bira jiru'},'Seller / pickup name':{am:'የሻጭ / የመውሰጃ ሰው ስም',om:'Maqaa gurguraa / nama bakka fudhannaa'},'Seller / pickup details':{am:'የሻጭ / የመውሰጃ ዝርዝሮች',om:'Odeeffannoo gurguraa / bakka fudhannaa'},'Shop/person name, area or landmark':{am:'የሱቅ / የሰው ስም፣ አካባቢ ወይም መለያ ቦታ',om:'Maqaa suuqii / namaa, naannoo ykn mallattoo bakka'},'Pickup person\'s name':{am:'ዕቃውን የሚያስረክብ ሰው ስም',om:'Maqaa nama meeshaa kennuu'},'Name of the person or shop':{am:'የሰው ወይም የሱቅ ስም',om:'Maqaa namaa ykn suuqii'},'Add seller phone (optional)':{am:'የሻጭ ስልክ ጨምር (አማራጭ)',om:'Bilbila gurguraa dabali (dirqama miti)'},'Sending city':{am:'የመነሻ ከተማ',om:'Magaalaa ka’umsaa'},'Destination city':{am:'የመድረሻ ከተማ',om:'Magaalaa gahumsaa'},'Recipient destination':{am:'የተቀባይ መድረሻ',om:'Bakka gahumsaa fudhataa'},'Share current location':{am:'አሁን ያሉበትን ቦታ ያጋሩ',om:'Bakka amma jirtan qoodaa'},'Send request to YOYA':{am:'ጥያቄውን ለYOYA ላክ',om:'Gaaffii YOYA’tti ergi'},'My service requests':{am:'የአገልግሎት ጥያቄዎቼ',om:'Gaaffii tajaajilaa koo'},'No service requests yet':{am:'እስካሁን ጥያቄ የለም',om:'Ammaaf gaaffiin hin jiru'},'English':{am:'እንግሊዝኛ',om:'Ingiliffa'},'Amharic':{am:'አማርኛ',om:'Afaan Amaaraa'},'Afaan Oromo':{am:'ኦሮምኛ',om:'Afaan Oromoo'},'Choose your language':{am:'ቋንቋዎን ይምረጡ',om:'Afaan keessan filadhaa'},'Language changes are saved on this device.':{am:'የቋንቋ ምርጫዎ በዚህ መሣሪያ ይቀመጣል።',om:'Filannoon afaanii meeshaa kana irratti ni kuufama.'},'Your account':{am:'የእርስዎ መለያ',om:'Herrega keessan'},'No new service requests':{am:'አዲስ ጥያቄ የለም',om:'Gaaffiin haaraan hin jiru'},'Review and quote services.':{am:'ጥያቄዎችን ይመርምሩ እና ዋጋ ይላኩ።',om:'Gaaffii ilaalaa gatii ergaa.'},'Send quotation to customer':{am:'ዋጋውን ለደንበኛ ላክ',om:'Gatii maamilaa ergi'},'Product price (ETB)':{am:'የምርት ዋጋ (ብር)',om:'Gatii oomishaa (ETB)'},'Delivery fee (ETB)':{am:'የማድረሻ ክፍያ (ብር)',om:'Kaffaltii geejjibaa (ETB)'},'Open map':{am:'ካርታ ክፈት',om:'Kaartaa bani'},'YOYA DELIVERY':{am:'YOYA ማድረሻ',om:'YOYA Geejjiba'},
      'CONTROL CENTRE':{am:'የቁጥጥር ማዕከል',om:'Giddugala to’annoo'},'FIELD OPERATIONS':{am:'የመስክ ሥራዎች',om:'Hojii dirree'},'CUSTOMER PORTAL':{am:'የደንበኛ መግቢያ',om:'Seensa maamilaa'},'Total deliveries':{am:'ጠቅላላ አቅርቦቶች',om:'Geejjiba waliigalaa'},'In progress':{am:'በሂደት ላይ',om:'Adeemsa irra'},'Completed':{am:'ተጠናቋል',om:'Xumurame'},'No deliveries yet':{am:'እስካሁን አቅርቦት የለም',om:'Ammaaf geejjibni hin jiru'},'Recent deliveries':{am:'የቅርብ ጊዜ አቅርቦቶች',om:'Geejjiba dhihoo'},'View all':{am:'ሁሉንም ይመልከቱ',om:'Hunda ilaali'},'Create your first delivery':{am:'የመጀመሪያ አቅርቦትዎን ይፍጠሩ',om:'Geejjiba jalqabaa uumi'},'Request a service':{am:'አገልግሎት ይጠይቁ',om:'Tajaajila gaafadhu'},'YOYA SERVICE REQUEST':{am:'የYOYA አገልግሎት ጥያቄ',om:'Gaaffii tajaajila YOYA'},'Tell us what you need. YOYA confirms details and sends your price before proceeding.':{am:'የሚፈልጉትን ይንገሩን። YOYA ዝርዝሮቹን አረጋግጦ ከመቀጠሉ በፊት ዋጋ ይልካል።',om:'Waan barbaaddan nutti himaa. YOYA odeeffannoo mirkaneessee itti fufuu dura gatii isiniif erga.'},'YOYA buys the item for you':{am:'YOYA ዕቃውን በእርስዎ ምትክ ይገዛል',om:'YOYA meeshaa isiniif bita'},'You already have an item elsewhere':{am:'ዕቃው በሌላ ቦታ አለ',om:'Meeshaan bakka bira jira'},'Send between cities':{am:'በከተሞች መካከል ይላኩ',om:'Magaalota gidduutti ergi'},'No payment is requested now. YOYA confirms the product or pickup details, calculates the route where possible, and sends a quotation first.':{am:'አሁን ክፍያ አይጠየቅም። YOYA የምርቱን ወይም የመውሰጃ ዝርዝሮችን አረጋግጦ ዋጋ ይልካል።',om:'Amma kaffaltiin hin gaafatamu. YOYA odeeffannoo oomishaa ykn bakka fudhannaa mirkaneessee jalqaba tilmaama gatii erga.'},'Request sent to YOYA':{am:'ጥያቄው ለYOYA ተልኳል',om:'Gaaffiin YOYA’tti ergame'},'Our team will contact the seller or pickup person, check the route and send your quotation in Chat. No payment is due until you review the quote.':{am:'ቡድናችን ሻጩን ወይም ዕቃው ያለበትን ሰው ያነጋግራል፣ መንገዱን ያረጋግጣል እና ዋጋውን በውይይት ይልካል። ዋጋውን እስኪያዩ ድረስ ክፍያ አይጠየቅም።',om:'Gareen keenya gurguraa ykn nama meeshaa qabu qunnamee, daandii mirkaneessee gatii Chat keessatti isiniif erga. Tilmaama hanga ilaaltanitti kaffaltiin hin jiru.'},'View my requests':{am:'ጥያቄዎቼን ይመልከቱ',om:'Gaaffii koo ilaali'},'Quotes and progress from YOYA.':{am:'ከYOYA የሚመጡ ዋጋዎች እና ሂደቶች።',om:'Tilmaama gatii fi adeemsa YOYA irraa.'},'Customer requests':{am:'የደንበኛ ጥያቄዎች',om:'Gaaffii maamilaa'},'Confirm route pins':{am:'የመንገድ ነጥቦችን ያረጋግጡ',om:'Qabxiiwwan daandii mirkaneessaa'},'Confirm delivery route':{am:'የማድረሻ መንገድን ያረጋግጡ',om:'Daandii geejjibaa mirkaneessaa'},'These numbers are GPS map coordinates, not questions for the customer. The destination should come from the customer\'s shared GPS. Set the pickup pin at the shop or collection point, because it is usually different from the customer\'s location.':{am:'እነዚህ በካርታ ላይ የሚጠቀሙ የGPS ቁጥሮች ናቸው፤ ለደንበኛው የሚቀርቡ ጥያቄዎች አይደሉም። የመድረሻ ቦታው ከደንበኛው የተጋራ GPS መምጣት አለበት። የመውሰጃ ነጥቡን ግን በሱቁ ወይም ዕቃው በሚሰበሰብበት ቦታ ያስቀምጡ።',om:'Lakkoofsi kun koordinaatii GPS kaartaa ti; gaaffii maamilaa miti. Bakki gahumsaa GPS maamilaan qoodame irraa dhufuu qaba. Qabxii fudhannaa garuu suuqii ykn bakka meeshaan irraa walitti qabamutti kaa\'i.'},'1. Pickup point · Shop or collection place':{am:'1. Bakka fudhannaa · Suuqii ykn bakka meeshaa irraa fudhatan',om:'1. Bakka fudhannaa · Suuqii ykn bakka meeshaa irraa fudhatan'},'Pickup pin is missing. Enter the shop/collection point coordinates so YOYA can calculate the road route.':{am:'የመውሰጃ ነጥብ አልተቀመጠም። YOYA የመንገድ ርቀትን እንዲያሰላ የሱቁን/መውሰጃ ቦታ የGPS ቁጥሮች ያስገቡ።',om:'Qabxiin fudhannaa hin jiru. YOYA fageenya daandii akka shallaguuf koordinaatii GPS suuqii/bakka fudhannaa galchi.'},'Pickup pin coordinates are set.':{am:'የመውሰጃ ነጥብ ተቀምጧል።',om:'Koordinaatiin bakka fudhannaa kaa\'ameera.'},'2. Destination · Customer\'s delivery place':{am:'2. መድረሻ · የደንበኛ ማድረሻ ቦታ',om:'2. Bakka gahumsaa · Bakka maamilaan itti fudhatu'},'Customer GPS coordinates are available. Check that the pin matches the delivery address.':{am:'የደንበኛው GPS ተገኝቷል። ነጥቡ ከማድረሻ አድራሻው ጋር መዛመዱን ያረጋግጡ።',om:'Koordinaatiin GPS maamilaa jira. Qabxiin kun teessoo gahumsaa wajjin akka walsimu mirkaneessi.'},'No destination GPS was received. Ask the customer to share their exact location in Chat, or enter the confirmed destination coordinates.':{am:'የመድረሻ GPS አልደረሰም። ደንበኛውን በChat ትክክለኛ ቦታውን እንዲያጋራ ይጠይቁ ወይም የተረጋገጠውን የGPS ቁጥር ያስገቡ።',om:'GPS bakka gahumsaa hin argamne. Maamilaan Chat keessatti bakka sirrii akka qoodu gaafadhu ykn koordinaatii mirkanaa\'e galchi.'},'Check pickup pin in Google Maps ↗':{am:'የመውሰጃ ነጥብን Google Maps ላይ ይመልከቱ ↗',om:'Qabxii fudhannaa Google Maps irratti ilaali ↗'},'Check destination pin in Google Maps ↗':{am:'የመድረሻ ነጥብን Google Maps ላይ ይመልከቱ ↗',om:'Qabxii gahumsaa Google Maps irratti ilaali ↗'},'Pickup latitude':{am:'የመውሰጃ ኬክሮስ',om:'Latitude bakka fudhannaa'},'Pickup longitude':{am:'የመውሰጃ ኬንትሮስ',om:'Longitude bakka fudhannaa'},'Destination latitude':{am:'የመድረሻ ኬክሮስ',om:'Latitude bakka gahumsaa'},'Destination longitude':{am:'የመድረሻ ኬንትሮስ',om:'Longitude bakka gahumsaa'},'Quote note':{am:'የዋጋ ማስታወሻ',om:'Yaadannoo gatii'},'Delivery fee · calculated by road route':{am:'የማድረሻ ክፍያ · በመንገድ ርቀት ይሰላል',om:'Kaffaltii geejjibaa · fageenya daandiitiin shallagama'},'4 ETB × road metres':{am:'4 ብር × የመንገድ ሜትር',om:'ETB 4 × meetira daandii'},'Calculate price & send quotation':{am:'ዋጋውን አስላ እና ላክ',om:'Gatii shallagiitii ergi'},'English interface':{am:'የእንግሊዝኛ በይነገጽ',om:'Fuula Ingiliffaa'},'Amharic interface':{am:'የአማርኛ በይነገጽ',om:'Fuula Afaan Amaaraa'},'No payments waiting':{am:'የሚጠባበቅ ክፍያ የለም',om:'Kaffaltiin eeggatu hin jiru'},'Search reference or item':{am:'ማጣቀሻ ወይም ዕቃ ፈልግ',om:'Lakkoofsa ykn meeshaa barbaadi'},'No deliveries found':{am:'አቅርቦት አልተገኘም',om:'Geejjibni hin argamne'},'No active deliveries':{am:'ንቁ አቅርቦት የለም',om:'Geejjibni socho’aa hin jiru'},'No assigned jobs':{am:'የተመደበ ሥራ የለም',om:'Hojii ramadame hin jiru'},'No active route':{am:'ንቁ መንገድ የለም',om:'Daandiin socho’aa hin jiru'},'Reply to customer…':{am:'ለደንበኛ መልስ ይስጡ…',om:'Maamilaa deebii kenni…'},'Choose a conversation':{am:'ውይይት ይምረጡ',om:'Haasa’a filadhu'},'Write a message to YOYA…':{am:'ለYOYA መልዕክት ይጻፉ…',om:'YOYA’tti ergaa barreessi…'},'Email address':{am:'የኢሜይል አድራሻ',om:'Teessoo imeelii'},'Password':{am:'የይለፍ ቃል',om:'Jecha icciitii'},'Full name':{am:'ሙሉ ስም',om:'Maqaa guutuu'},'Sign in':{am:'ግባ',om:'Seeni'},'Create your account':{am:'መለያዎን ይፍጠሩ',om:'Herrega keessan uumaa'},'Welcome back':{am:'እንኳን ተመለሱ',om:'Baga deebitan'},'Coming soon':{am:'በቅርቡ ይመጣል',om:'Dhiheenyatti ni dhufa'},'Open pickup map':{am:'የመውሰጃ ካርታ ክፈት',om:'Kaartaa fudhannaa bani'},'Open destination map':{am:'የመድረሻ ካርታ ክፈት',om:'Kaartaa gahumsaa bani'},'Navigate':{am:'መንገድ አሳይ',om:'Daandii agarsiisi'},"Seller / pickup person's name":{am:'የሻጭ / መውሰጃ ሰው ስም',om:'Maqaa gurguraa / nama meeshaa qabu'},'Optional':{am:'አማራጭ',om:'Dirqama miti'},'Required':{am:'አስፈላጊ',om:'Dirqama'},'Example: Tibs, doro wot, special atakilt…':{am:'ምሳሌ፦ ጥብስ፣ ዶሮ ወጥ፣ ስፔሻል አትክልት…',om:'Fakkeenya: Tibs, doro wot, atakilt addaa…'},'Describe the item and handling instructions':{am:'ዕቃውን እና የአያያዝ መመሪያዎችን ይግለጹ',om:'Meeshaa fi qajeelfama qabannaa ibsi'},"Shop, restaurant or person's name":{am:'የሱቅ፣ ሬስቶራንት ወይም የሰው ስም',om:'Maqaa suuqii, mana nyaataa ykn namaa'},'Seller phone number (optional)':{am:'የሻጭ ስልክ ቁጥር (አማራጭ)',om:'Lakkoofsa bilbila gurguraa (dirqama miti)'},'Your phone number for YOYA to contact you':{am:'YOYA እንዲያገኝዎት የስልክ ቁጥርዎ',om:'Lakkoofsa bilbilaa YOYA isin qunnamuuf'},'Who should receive it?':{am:'ማን ይቀበላል?',om:'Eenyutu fudhata?'},'+251…':{am:'+251…',om:'+251…'},'Pickup person and collection place':{am:'ዕቃውን የሚያስረክብ ሰው እና የመውሰጃ ቦታ',om:'Nama meeshaa kennuu fi bakka fudhannaa'},'Who has the item? Give their name, phone if available, area, landmark and how YOYA can meet them.':{am:'ዕቃው ማን ጋር ነው? ስማቸውን፣ ካለ ስልካቸውን፣ አካባቢውን፣ መለያ ቦታውን እና YOYA እንዴት እንደሚያገኛቸው ይጻፉ።',om:'Meeshaan eenyu bira jira? Maqaa, bilbila yoo jiraate, naannoo, mallattoo bakka fi akkamitti YOYA akka isaan qunnamu barreessaa.'},'Area, neighbourhood, nearby landmark, building/shop name, directions and best place to meet. YOYA will call to confirm.':{am:'አካባቢ፣ ሰፈር፣ ቅርብ መለያ ቦታ፣ የህንፃ/ሱቅ ስም፣ አቅጣጫ እና ለመገናኘት የሚመች ቦታ ይጻፉ። YOYA በስልክ ያረጋግጣል።',om:'Naannoo, ganda, mallattoo dhihoo, maqaa gamoo/suuqii, kallattii fi bakka wal argitan barreessaa. YOYA bilbilaan mirkaneessa.'},'Describe where YOYA should collect the item and how to find the pickup person.':{am:'YOYA ዕቃውን ከየት እንደሚወስድ እና ዕቃውን የያዘውን ሰው እንዴት እንደሚያገኝ ይግለጹ።',om:'Bakka YOYA meeshaa irraa fudhatuu fi nama meeshaa qabu akkamitti akka argatu ibsi.'},'Shop name, area, landmark or any useful details':{am:'የሱቅ ስም፣ አካባቢ፣ መለያ ቦታ ወይም ሌላ ጠቃሚ መረጃ',om:'Maqaa suuqii, naannoo, mallattoo bakka ykn odeeffannoo barbaachisaa'},'Recipient address and meeting instructions':{am:'የተቀባይ አድራሻ እና የመገናኛ መመሪያ',om:'Teessoo fudhataa fi qajeelfama wal arguu'},'Delivery address':{am:'የማድረሻ አድራሻ',om:'Teessoo geejjibaa'},'Add an area or landmark':{am:'አካባቢ ወይም መለያ ቦታ ያክሉ',om:'Naannoo ykn mallattoo bakka dabalaa'},'Area, street, building or nearby landmark':{am:'አካባቢ፣ መንገድ፣ ሕንፃ ወይም ቅርብ መለያ ቦታ',om:'Naannoo, daandii, gamoo ykn mallattoo dhihoo'},'Share exact location':{am:'ትክክለኛ ቦታዎን ያጋሩ',om:'Bakka sirrii keessan qoodaa'},'Getting location…':{am:'ቦታውን በማግኘት ላይ…',om:'Bakka argachaa jira…'},'Location added · Share again':{am:'ቦታ ታክሏል · እንደገና ያጋሩ',om:'Bakka dabalame · irra deebi’ii qoodaa'},'Shop name, area or landmark':{am:'የሱቅ ስም፣ አካባቢ ወይም መለያ ቦታ',om:'Maqaa suuqii, naannoo ykn mallattoo bakka'},'Food':{am:'ምግብ',om:'Nyaata'},'Groceries':{am:'ግሮሰሪ',om:'Meeshaalee manaa'},'Clothes':{am:'ልብስ',om:'Uffata'},'Fruit & vegetables':{am:'ፍራፍሬ እና አትክልት',om:'Muduraa fi kuduraa'},'Perfume & beauty':{am:'ሽቶ እና ውበት',om:'Urgaa fi miidhagina'},'Electronics':{am:'ኤሌክትሮኒክስ',om:'Elektirooniksii'},'Package':{am:'ጥቅል',om:'Paakeejii'},'Documents':{am:'ሰነዶች',om:'Sanadoota'},'Other':{am:'ሌላ',om:'Kan biraa'}
    };
    const root=document.querySelector('.app-shell');if(!root)return;
    
    const apply=(node:Node)=>{if(node.nodeType===Node.TEXT_NODE){const t=node as Text;let original=(t as any).__yoyaOriginal??t.nodeValue??'';const previous=(t as any).__yoyaTranslated;if(previous!==undefined&&t.nodeValue!==previous)original=t.nodeValue??original;(t as any).__yoyaOriginal=original;const value=translations[original.trim()];const next=value?original.replace(original.trim(),language==='am'?value.am:language==='om'?value.om:original.trim()):language==='en'?original:t.nodeValue;(t as any).__yoyaTranslated=next;if(t.nodeValue!==next)t.nodeValue=next;return;}if(node.nodeType!==Node.ELEMENT_NODE)return;const el=node as Element;['placeholder','title','aria-label'].forEach(key=>{const current=el.getAttribute(key);if(current!==null){const storeKey='data-yoya-original-'+key.replace('aria-','');let original=el.getAttribute(storeKey)??current;const lastKey=storeKey+'-translated';const previous=el.getAttribute(lastKey);if(previous!==null&&current!==previous)original=current;if(!el.hasAttribute(storeKey)||previous!==null&&current!==previous)el.setAttribute(storeKey,original);const value=translations[original.trim()];const next=value?(language==='am'?value.am:language==='om'?value.om:original):language==='en'?original:current;el.setAttribute(lastKey,next);if(current!==next)el.setAttribute(key,next)}});el.childNodes.forEach(apply)};
    apply(root);const observer=new MutationObserver(records=>records.forEach(record=>{if(record.type==='characterData')apply(record.target);record.addedNodes.forEach(apply)}));observer.observe(root,{subtree:true,childList:true,characterData:true});return()=>observer.disconnect();
  },[language])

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
      const { data: requestRows, error: requestError } = await supabase.from('yoya_service_requests').select('*').order('created_at',{ascending:false}).limit(200)
      if (requestError) throw requestError
      setServiceRequests(requestRows || [])
      setAgents((a.data || []) as Agent[])
      const { data: chatRows } = await supabase.from('yoya_chat_messages').select('*').order('created_at', { ascending: true }).limit(500)
      const hydratedChatRows = await Promise.all((chatRows || []).map(async (m:any) => {
        if (!['image','payment_receipt'].includes(m.message_type) || !m.body) return m
        const bucket = m.message_type === 'payment_receipt' ? 'yoya-payment-receipts' : 'yoya-chat-images'
        const { data } = await supabase.storage.from(bucket).createSignedUrl(m.body, 60 * 60)
        return { ...m, image_url: data?.signedUrl || '' }
      }))
      setChatMessages(hydratedChatRows)
      const latestCustomerId = [...hydratedChatRows].reverse().find((m:any) => m.sender_role === 'customer')?.customer_id
      if (latestCustomerId) setChatRecipientId((current:any) => current && hydratedChatRows.some((m:any) => m.customer_id === current) ? current : latestCustomerId)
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
        const [liveRows,agentRows] = await Promise.all([supabase.from('customer_live_locations').select('*').in('order_id', activeIds),supabase.from('agent_live_locations').select('*').in('order_id', activeIds)])
        const next: Record<string, any> = {}
        ;(liveRows.data || []).forEach((x: any) => { next[x.order_id] = { ...next[x.order_id], customer: x } })
        ;(agentRows.data || []).forEach((x: any) => { next[x.order_id] = { ...next[x.order_id], agent: x } })
        setLocations(next)
      } else setLocations({})
    } else {
      const { data, error: queryError } = await supabase.from('delivery_orders').select('*').eq('customer_id', userId).order('created_at', { ascending: false })
      if (queryError) throw queryError
      setOrders((data || []) as Order[])
      const { data: requestRows, error: requestError } = await supabase.from('yoya_service_requests').select('*').eq('customer_id',userId).order('created_at',{ascending:false}).limit(100)
      if (requestError) throw requestError
      setServiceRequests(requestRows || [])
      const { data: chatRows } = await supabase.from('yoya_chat_messages').select('*').eq('customer_id', userId).order('created_at', { ascending: true }).limit(300)
      const hydratedChatRows = await Promise.all((chatRows || []).map(async (m:any) => {
        if (!['image','payment_receipt'].includes(m.message_type) || !m.body) return m
        const bucket = m.message_type === 'payment_receipt' ? 'yoya-payment-receipts' : 'yoya-chat-images'
        const { data } = await supabase.storage.from(bucket).createSignedUrl(m.body, 60 * 60)
        return { ...m, image_url: data?.signedUrl || '' }
      }))
      setChatMessages(hydratedChatRows)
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
          supabase.from('profiles').select('full_name,language').eq('id', next.user.id).maybeSingle()
        ])
        setRole(r)
        setProfileName(p.data?.full_name || next.user.user_metadata?.full_name || next.user.email || 'YOYA user')
        if(p.data?.language)setLanguage(p.data.language as 'en'|'am'|'om');setLanguageReady(true)
      }
      setBooting(false)
    }).catch(() => setBooting(false))
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, next) => {
      setSession(next)
      if (next?.user) {
        const [r,p] = await Promise.all([resolveRole(next.user.id),supabase.from('profiles').select('full_name,language').eq('id',next.user.id).maybeSingle()])
        setRole(r)
        if(p.data?.language)setLanguage(p.data.language as 'en'|'am'|'om');setLanguageReady(true)
        setProfileName(next.user.user_metadata?.full_name || next.user.email || 'YOYA user')
        setPage('overview')
      } else {
        setRole('customer')
        setLanguageReady(false)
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
      .on('postgres_changes', { event: '*', schema: 'public', table: 'yoya_service_requests' }, () => refresh(role, session.user.id).catch(() => {}))
    if (role === 'admin' || role === 'agent') {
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
          setLocations(current=>({...current,[order.id]:{...current[order.id],agent:{lat:p.coords.latitude,lng:p.coords.longitude,accuracy_m:p.coords.accuracy,heading:p.coords.heading,speed_mps:p.coords.speed,updated_at:new Date().toISOString()}}}))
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
    if (!session?.user.id || (!chatDraft.trim() && !chatImageFile)) return
    const customerId = role === 'admin' ? chatRecipientId : session.user.id
    if (role === 'admin' && !customerId) return notify('Choose a customer conversation first.')
    setBusy('chat-send')
    try {
      let messageType = 'text'
      let body = chatDraft.trim()
      if (chatImageFile) {
        if (!['image/jpeg','image/png','image/webp'].includes(chatImageFile.type)) throw new Error('Choose a JPG, PNG or WEBP image.')
        if (chatImageFile.size > 8 * 1024 * 1024) throw new Error('Images must be 8 MB or smaller.')
        const extension = chatImageFile.type === 'image/png' ? 'png' : chatImageFile.type === 'image/webp' ? 'webp' : 'jpg'
        const path = `${customerId}/${crypto.randomUUID()}.${extension}`
        const { error: uploadError } = await supabase.storage.from('yoya-chat-images').upload(path, chatImageFile, { contentType: chatImageFile.type, upsert: false })
        if (uploadError) throw uploadError
        messageType = 'image'
        body = path
      }
      const { error: sendError } = await supabase.from('yoya_chat_messages').insert({
        customer_id: customerId, sender_id: session.user.id, sender_role: role === 'admin' ? 'admin' : 'customer',
        message_type: messageType, body
      })
      if (sendError) throw sendError
      setChatDraft('')
      setChatImageFile(null)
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
  async function signOut() { setBusy('logout'); try { const {error:logoutError}=await supabase.auth.signOut({scope:'local'}); if(logoutError)throw logoutError; setAuthOpen(false);setPage('overview');setMobileNav(false);setSession(null);setRole('customer');setOrders([]);setAgents([]);setServiceRequests([]);setChatMessages([]);notify('You have signed out.') } catch(e){notify(e instanceof Error?'Sign out failed: '+e.message:'Sign out failed. Please try again.')} finally{setBusy('')} }
  function showAuth(mode: 'signin' | 'signup') { setAuthMode(mode); setAuthOpen(true); setError(''); setNotice('') }

  async function shareRecipientLocation() {
    setBusy('share-recipient-location'); setError('')
    try {
      const point = await getPosition()
      setRecipientPoint(point)
      notify('Exact delivery location added to your request.')
    } catch(e) { setError(e instanceof Error ? e.message : 'Could not get your location.') }
    finally { setBusy('') }
  }
  async function createDelivery(event: FormEvent) {
    event.preventDefault()
    if (!session?.user.id) return
    if (!customerPhone.trim()) return setError('Enter your contact phone number.')
    if (!recipientPhone.trim()) return setError('Enter the recipient phone number.')
    if (serviceType === 'collect_and_deliver' && !pickupInstructions.trim()) return setError('Describe where YOYA should collect the item and how to find the pickup person.')
    if (serviceType !== 'express_city_to_city' && !recipientDirections.trim() && !recipientPoint) return setError('Add the delivery address or share the exact location.')
    if (serviceType === 'express_city_to_city' && (!originCity.trim() || !destinationCity.trim())) return setError('Enter both the sending city and destination city.')
    setBusy('create'); setError('')
    try {
      const { data, error: insertError } = await supabase.from('yoya_service_requests').insert({customer_id:session.user.id,service_type:serviceType,category,item_description:description.trim(),seller_name:sellerName.trim()||null,seller_phone:sellerPhone.trim()||null,customer_phone:customerPhone.trim(),pickup_lat:null,pickup_lng:null,pickup_accuracy_m:null,pickup_note:pickupInstructions.trim()||null,recipient_name:recipientName.trim(),recipient_phone:recipientPhone.trim(),destination_lat:recipientPoint?.lat??null,destination_lng:recipientPoint?.lng??null,destination_accuracy_m:recipientPoint?.accuracy??null,customer_note:recipientDirections.trim()||null,origin_city:originCity.trim()||null,destination_city:destinationCity.trim()||null}).select('*').single()
      if (insertError) throw insertError
      const details=[`YOYA SERVICE REQUEST #${shortId(data.id)}`,`Service: ${serviceType.replace(/_/g,' ')}`,`Item: ${description.trim()}`,`Seller / pickup: ${sellerName.trim()||'Not provided'}`,`Seller phone: ${sellerPhone.trim()||'Not provided'}`,`Customer phone: ${customerPhone.trim()}`,`Pickup instructions: ${pickupInstructions.trim()||'Not provided'}`,`Recipient: ${recipientName.trim()} · ${recipientPhone.trim()}`,`Delivery directions: ${recipientDirections.trim()||'GPS pin shared'}`,`Destination GPS: ${recipientPoint?`${recipientPoint.lat}, ${recipientPoint.lng} (±${Math.round(recipientPoint.accuracy||0)} m)`:'Not shared'}`]
      const {error:chatError}=await supabase.from('yoya_chat_messages').insert({customer_id:session.user.id,sender_id:session.user.id,sender_role:'customer',message_type:'system',body:details.join('\n')})
      if(chatError)throw chatError
      if(recipientPoint){const {error:locationError}=await supabase.from('yoya_chat_messages').insert({customer_id:session.user.id,sender_id:session.user.id,sender_role:'customer',message_type:'location',body:'Delivery destination GPS shared with YOYA',latitude:recipientPoint.lat,longitude:recipientPoint.lng,location_accuracy_m:recipientPoint.accuracy||null});if(locationError)throw locationError}
      setOrderResult(null);setPage('chat');setDescription('');setRecipientName('');setRecipientPhone('');setCustomerPhone('');setSellerName('');setSellerPhone('');setPickupInstructions('');setRecipientDirections('');setRecipientPoint(null)
      await refresh('customer',session.user.id)
      notify('Request sent. Details and GPS were sent to YOYA Support Chat.')
    } catch(e){setError(e instanceof Error?e.message:'Could not send your request.')}
    finally{setBusy('')}
  }
  async function sendServiceQuote(request:any, productPrice:number, note:string, pickupPoint:Point, destinationPoint:Point) {
    if(request.service_type==='express_city_to_city')return notify('Express city-to-city pricing is not configured yet. This request is saved for manual review.')
    if(!pickupPoint||!destinationPoint)return notify('Confirm both route points on the map before calculating the route. Admin should call the pickup person and recipient to confirm exact meeting points.')
    setBusy('quote-'+request.id)
    try {
      const validEthiopiaPoint=(p:Point)=>Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&p.lat>=3&&p.lat<=15&&p.lng>=33&&p.lng<=48
      if(!validEthiopiaPoint(pickupPoint)||!validEthiopiaPoint(destinationPoint))throw new Error('A route pin is outside Ethiopia or invalid. Ask the customer to share their real GPS location again, then retry.')
      const straightLine=haversineMetres(pickupPoint.lat,pickupPoint.lng,destinationPoint.lat,destinationPoint.lng)
      let distance=0;let duration=0;let geometry:any={type:'LineString',coordinates:[[pickupPoint.lng,pickupPoint.lat],[destinationPoint.lng,destinationPoint.lat]]}
      if(straightLine>25){
        const routeResponse=await fetch(`https://router.project-osrm.org/route/v1/driving/${pickupPoint.lng},${pickupPoint.lat};${destinationPoint.lng},${destinationPoint.lat}?overview=full&geometries=geojson`)
        if(!routeResponse.ok)throw new Error('The route service is unavailable. Try again shortly.')
        const routeData=await routeResponse.json();const route=routeData.routes?.[0]
        if(!route||!Number.isFinite(route.distance)||!Number.isFinite(route.duration))throw new Error('No road route found between these points. Check the map pins.')
        if(route.distance<straightLine*0.85||route.distance>100000||route.distance>straightLine*8+2000)throw new Error('The route service returned an implausible distance. No quotation was sent. Check both map pins and try again.')
        distance=Math.ceil(route.distance);duration=Math.round(route.duration);geometry=route.geometry
      }
      const deliveryFee=distance*4
      const contribution=request.service_type==='buy_and_deliver'?Math.round(productPrice*50)/100:0
      const total=Math.round((contribution+deliveryFee)*100)/100
      const {error:quoteError}=await supabase.from('yoya_service_requests').update({pickup_lat:pickupPoint.lat,pickup_lng:pickupPoint.lng,destination_lat:destinationPoint.lat,destination_lng:destinationPoint.lng,route_distance_m:distance,route_duration_s:duration,route_geometry:geometry,product_price_etb:productPrice,customer_contribution_etb:contribution,delivery_fee_etb:deliveryFee,quote_total_etb:total,quote_note:note||null,quote_sent_at:new Date().toISOString(),status:'quote_sent',updated_at:new Date().toISOString()}).eq('id',request.id)
      if(quoteError)throw quoteError
      const quoteMessage=`YOYA quotation #${shortId(request.id)}: road distance ${distance} m × 4 ETB = delivery ${money(deliveryFee)}. Product ${money(productPrice)}; your 50% product deposit ${money(contribution)}; delivery ${money(deliveryFee)}; due now ${money(total)}; remaining product balance ${money(Math.max(0,productPrice-contribution))} is payable after delivery. Bank: ${settings.bank_name||'Not configured'}; Account name: ${settings.account_name||'Not configured'}; Account number: ${settings.account_number||'Not configured'}. Transfer using your bank app, then upload the receipt in your request page or send it here in Chat. ${note||''}`
      const {error:chatError}=await supabase.from('yoya_chat_messages').insert({customer_id:request.customer_id,sender_id:session?.user.id,sender_role:'admin',message_type:'system',body:quoteMessage})
      if(chatError)throw chatError
      await refresh('admin',session?.user.id);notify(`Quote sent: ${distance} m × 4 ETB = ${money(deliveryFee)}.`)
    }catch(e){notify(e instanceof Error?e.message:'Could not send quotation.')}
    finally{setBusy('')}
  }
  async function acceptServiceQuote(request:any) {
    setBusy('accept-'+request.id)
    try{const {error:acceptError}=await supabase.rpc('yoya_accept_service_quote',{p_request_id:request.id});if(acceptError)throw acceptError;await refresh('customer',session?.user.id);setPage('orders');notify('Quotation accepted. Your payment page is now in Delivery History.')}
    catch(e){notify(e instanceof Error?e.message:'Could not accept quotation.')}
    finally{setBusy('')}
  }
  async function uploadReceipt(order: Order, file?: File, balance = false): Promise<boolean> {
    if (!session?.user.id) return false
    const existingPath = balance ? order.balance_payment_receipt_path : order.payment_receipt_path
    const alreadySubmitted = balance ? order.balance_payment_status === 'submitted' : order.payment_status === 'submitted'
    let path = file ? null : (alreadySubmitted ? existingPath : null)
    setBusy('receipt-' + order.id)
    try {
      // Reuse a saved receipt if its payment RPC succeeded but the chat insert failed.
      if (!path) {
        if (!file) throw new Error('Choose your bank receipt first.')
        if (!['image/jpeg','image/png','image/webp','application/pdf'].includes(file.type)) throw new Error('Choose a JPG, PNG, WebP or PDF receipt.')
        if (file.size > 5 * 1024 * 1024) throw new Error('Receipt must be 5 MB or smaller.')
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
        path = `${order.id}/${Date.now()}-${safeName}`
        const { error: uploadError } = await supabase.storage.from('yoya-payment-receipts').upload(path, file, { contentType: file.type, upsert: false })
        if (uploadError) throw new Error('Storage upload: ' + uploadError.message)
        const { error: rpcError } = await supabase.rpc(balance ? 'customer_submit_balance_payment' : 'customer_submit_payment', { p_order_id: order.id, p_receipt_path: path })
        if (rpcError) throw new Error('Payment submission: ' + rpcError.message)
      }
      if (!balance) {
        const { error: chatError } = await supabase.from('yoya_chat_messages').insert({
          customer_id: order.customer_id, sender_id: session.user.id, sender_role: 'customer',
          message_type: 'payment_receipt', body: path
        })
        if (chatError) throw new Error('Receipt saved, but chat sharing failed: ' + chatError.message)
      }
      await refresh('customer', session.user.id)
      setPage('chat')
      notify('Receipt shared with YOYA Support. They will verify the payment.')
      return true
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown upload error.'
      notify('Receipt upload failed: ' + message)
      return false
    } finally { setBusy('') }
  }
  async function openReceipt(order: Order, balance = false) {
    const receiptPath = balance ? order.balance_payment_receipt_path : order.payment_receipt_path
    if (!receiptPath) return
    setBusy('view-' + order.id)
    try {
      const { data, error: e } = await supabase.storage.from('yoya-payment-receipts').createSignedUrl(receiptPath, 300)
      if (e) throw e
      setReceiptPreview({ url: data.signedUrl, title: (balance ? 'Remaining balance' : 'Initial payment') + ' receipt · #' + shortId(order.id), isPdf: receiptPath.toLowerCase().split('?')[0].endsWith('.pdf') })
    } catch (e) { notify(e instanceof Error ? e.message : 'Could not open receipt.') }
    finally { setBusy('') }
  }
  async function reviewPayment(order: Order, approved: boolean, balance = false) {
    setBusy('review-' + order.id)
    try {
      const { error: e } = await supabase.rpc(balance ? 'admin_review_balance_payment' : 'admin_review_payment', { p_order_id: order.id, p_approved: approved, p_note: reviewNotes[order.id] || null })
      if (e) throw e
      await refresh('admin', session?.user.id); notify(balance ? (approved ? 'Remaining balance approved.' : 'Remaining balance rejected.') : (approved ? 'Payment approved.' : 'Payment rejected.'))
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
    ? [{ id: 'overview', label: 'Overview', icon: LayoutDashboard }, { id: 'orders', label: 'All deliveries', icon: ClipboardList }, { id: 'requests', label: 'Service requests', icon: ClipboardList }, { id: 'payments', label: 'Payment review', icon: Wallet }, { id: 'agents', label: 'Agents', icon: Bike }, { id: 'tracking', label: 'Live tracking', icon: Navigation }, { id: 'chat', label: 'Support inbox', icon: MessageCircle }, { id: 'settings', label: 'Pricing & bank', icon: Settings }]
    : role === 'agent'
      ? [{ id: 'overview', label: 'My assigned jobs', icon: LayoutDashboard }, { id: 'tracking', label: 'Location sharing', icon: Navigation }]
      : [{ id: 'overview', label: 'Overview', icon: LayoutDashboard }, { id: 'orders', label: 'Deliveries', icon: Package }, { id: 'chat', label: 'Chat with YOYA', icon: MessageCircle }, { id: 'account', label: 'Account', icon: UserCircle }, { id: 'market', label: 'Market', icon: Store }]
  navItems.push({id:'language',label:'Language',icon:Languages})

  if (booting) return <main className="boot-screen"><span className="brand-symbol">Y</span><span>YOYA DELIVERY</span><span className="boot-dot"/></main>

  return (
    <main className="app-shell">
      {!session ? <Landing onLogin={() => showAuth('signin')} onSignup={() => showAuth('signup')} /> : role === 'agent' ? <AgentDriverScreen orders={orders.filter(o => !['delivered','cancelled'].includes(o.status))} locations={locations} onStatus={updateAgentStatus} busy={busy} profileName={profileName} onSignOut={signOut}/> : (
        <div className="workspace">
          <aside className={mobileNav ? 'sidebar sidebar-open' : 'sidebar'}>
            <a className="brand-lockup" href="/" onClick={e => { e.preventDefault(); setPage('overview') }}><span className="brand-symbol">Y</span><span className="brand-word">YOYA<span>DELIVERY</span></span></a>
            <div className="workspace-label">{role === 'admin' ? 'CONTROL CENTRE' : 'CUSTOMER PORTAL'}</div>
            <nav className="side-nav">{navItems.map(({ id, label, icon: Icon }) => <button key={id} className={page === id ? 'side-link active' : 'side-link'} onClick={() => { setPage(id); setMobileNav(false) }}><Icon size={17}/>{label}{id === 'payments' && orders.some(o => o.payment_status === 'submitted') && <span className="nav-count">{orders.filter(o => o.payment_status === 'submitted' || o.balance_payment_status === 'submitted').length}</span>}</button>)}</nav>
            <div className="sidebar-bottom"><div className="profile-mini"><span className="avatar">{(profileName || 'Y').slice(0,1).toUpperCase()}</span><span><b>{profileName}</b><small>{role}</small></span></div><button className="side-link signout" onClick={signOut}><LogOut size={16}/> Sign out</button></div>
          </aside>
          {mobileNav && <button className="nav-scrim" onClick={() => setMobileNav(false)} aria-label="Close navigation"/>}
          <section className="main-panel">
            <header className="workspace-topbar"><div className="topbar-leading"><button className="mobile-nav-trigger" onClick={() => setMobileNav(v => !v)} aria-label="Open navigation"><Menu size={19}/></button><div><span className="top-kicker">YOYA DELIVERY / {role.toUpperCase()}</span><h1>{page === 'new' ? 'Request a service' : navItems.find(n => n.id === page)?.label || title}</h1></div></div><div className="topbar-right"><span className="secure-pill"><ShieldCheck size={14}/> Secure workspace</span><button className={refreshing?'icon-button is-spinning':'icon-button'} onClick={async () => { setRefreshing(true); try { await refresh() } catch(e) { notify(e instanceof Error?e.message:'Refresh failed') } finally { setRefreshing(false) } }} title="Refresh data" aria-label="Refresh data" disabled={refreshing}><RefreshCw size={16}/></button><span className="avatar top-avatar">{(profileName || 'Y').slice(0,1).toUpperCase()}</span>{role!=='customer'&&<button className="topbar-signout" onClick={signOut} disabled={busy==='logout'}><LogOut size={15}/>{busy==='logout'?'Signing out…':'Sign out'}</button>}</div></header>
            <div className={page === 'chat' ? 'page-content chat-page-content' : 'page-content'}>
              {role === 'customer' && page === 'overview' && <CustomerOverview orders={orders} onNew={() => setPage('new')} onOrders={() => setPage('orders')} onMarket={() => setPage('market')} onLive={setCustomerLive} liveEnabled={liveEnabled} busy={busy} settings={settings} onUpload={uploadReceipt}/>}
              {role === 'customer' && page === 'new' && <section className="panel-card form-panel"><div className="panel-heading"><div><span className="eyebrow-small">YOYA SERVICE REQUEST</span><h2>What can we help you with?</h2><p>Tell us what you need. YOYA confirms details and sends your price before proceeding.</p></div><span className="panel-icon"><Package/></span></div>
                {orderResult ? <div className="success-result"><CheckCircle2 size={34}/><h3>Request sent to YOYA</h3><p>Reference #{shortId(orderResult.request.id)}</p><p>Our team will contact the seller or pickup person, check the route and send your quotation in Chat. No payment is due until you review the quote.</p><button className="btn-primary" onClick={()=>{setOrderResult(null);setPage('orders')}}>View my requests <ArrowRight size={16}/></button></div> : <form onSubmit={createDelivery} className="delivery-form">
                  <div className="service-mode-grid"><button type="button" className={serviceType==='buy_and_deliver'?'service-mode active':'service-mode'} onClick={()=>setServiceType('buy_and_deliver')}><ShoppingBag/><b>Buy & deliver</b><small>YOYA buys the item for you</small></button><button type="button" className={serviceType==='collect_and_deliver'?'service-mode active':'service-mode'} onClick={()=>setServiceType('collect_and_deliver')}><Package/><b>Collect & deliver</b><small>You already have an item elsewhere</small></button><button type="button" className={serviceType==='express_city_to_city'?'service-mode active':'service-mode'} onClick={()=>setServiceType('express_city_to_city')}><Truck/><b>Express city-to-city</b><small>Send between cities</small></button></div>
                  <div className="form-grid"><label>What do you need? <select value={category} onChange={e=>setCategory(e.target.value)}>{['Food','Groceries','Clothes','Fruit & vegetables','Perfume & beauty','Electronics','Package','Documents','Other'].map(v=><option key={v}>{v}</option>)}</select></label><label className="full-field">Describe the item or product<input value={description} onChange={e=>setDescription(e.target.value)} minLength={2} maxLength={1000} required placeholder={serviceType==='buy_and_deliver'?'Example: Tibs, doro wot, special atakilt…':'Describe the item and handling instructions'}/></label>
                    {serviceType!=='express_city_to_city'&&<><label>{serviceType==='collect_and_deliver'?"Pickup person's name":'Seller / pickup details'} <span className="optional">Required</span><input value={sellerName} onChange={e=>setSellerName(e.target.value)} required placeholder={serviceType==='collect_and_deliver'?'Name of the person or shop':'Shop/person name, area or landmark'}/></label><div className="full-field seller-phone-toggle"><button type="button" className="btn-outline btn-small" onClick={()=>setShowSellerPhone(v=>!v)}>{showSellerPhone?'− Hide optional seller phone':'+ Add seller phone (optional)'}</button>{showSellerPhone&&<input value={sellerPhone} onChange={e=>setSellerPhone(e.target.value)} placeholder="Seller phone number (optional)"/>}</div></>}
                    <label>Customer phone<input value={customerPhone} onChange={e=>setCustomerPhone(e.target.value)} required placeholder="Your phone number for YOYA to contact you"/></label>
                    <label>Recipient name<input value={recipientName} onChange={e=>setRecipientName(e.target.value)} required placeholder="Who should receive it?"/></label><label>Recipient phone<input value={recipientPhone} onChange={e=>setRecipientPhone(e.target.value)} required placeholder="+251…"/></label>
                    {serviceType==='express_city_to_city'&&<><label>Sending city<input value={originCity} onChange={e=>setOriginCity(e.target.value)} required placeholder="e.g. Bule Hora"/></label><label>Destination city<input value={destinationCity} onChange={e=>setDestinationCity(e.target.value)} required placeholder="e.g. Shashamane"/></label></>}
                  </div>
                  {serviceType!=='express_city_to_city'&&<div className="form-grid">{serviceType==='collect_and_deliver'&&<label className="full-field">Pickup location <span className="optional">Required</span><textarea value={pickupInstructions} onChange={e=>setPickupInstructions(e.target.value)} required placeholder="Area, landmark and how to find the pickup point"/></label>}<div className="full-field location-entry"><label>Delivery address <span className="optional">Add an area or landmark</span><textarea value={recipientDirections} onChange={e=>setRecipientDirections(e.target.value)} required={!recipientPoint} placeholder="Area, street, building or nearby landmark"/></label><button type="button" className="btn-outline btn-small share-exact-location" onClick={shareRecipientLocation} disabled={busy==='share-recipient-location'}><MapPin size={15}/>{busy==='share-recipient-location'?'Getting location…':recipientPoint?'Location added · Share again':'Share exact location'}</button>{recipientPoint&&<small className="location-confirmation"><CheckCircle2 size={13}/> Exact pin added · ±{Math.round(recipientPoint.accuracy||0)} m accuracy</small>}</div></div>}
                  <div className="notice-line"><AlertTriangle size={15}/> No payment is requested now. YOYA confirms the product or pickup details, calculates the route where possible, and sends a quotation first.</div>{error&&<p className="inline-error">{error}</p>}<button className="btn-primary btn-wide" disabled={busy==='create'}>{busy==='create'?'Sending request…':'Send request to YOYA'} <ArrowRight size={16}/></button>
                </form>}</section>}
              {role === 'customer' && page === 'orders' && <><OrderList orders={visibleOrders} role={role} onUpload={uploadReceipt} busy={busy} onLive={setCustomerLive} liveEnabled={liveEnabled} settings={settings}/><CustomerServiceRequests requests={serviceRequests} busy={busy} onAccept={acceptServiceQuote}/></>}
              {role === 'customer' && page === 'chat' && <ChatPanel messages={chatMessages} userId={session.user.id} draft={chatDraft} setDraft={setChatDraft} imageFile={chatImageFile} setImageFile={setChatImageFile} onSend={sendChatMessage} onShareLocation={sendChatLocation} busy={busy} requests={serviceRequests} onAccept={(r:any)=>r.status==='accepted'?setPage('orders'):acceptServiceQuote(r)}/>}
              {role === 'customer' && page === 'account' && <AccountPanel name={profileName} email={session.user.email || ''} onSignOut={signOut}/>}
              {role === 'customer' && page === 'market' && <MarketComingSoon onDelivery={ () => setPage('new') }/>}
              {page === 'language' && <LanguagePanel language={language} onChange={setLanguage}/> }
              {role === 'admin' && page === 'overview' && <AdminOverview stats={stats} orders={orders} agents={agents} onNavigate={setPage}/>}
              {role === 'admin' && page === 'orders' && <AdminOrders orders={visibleOrders} agents={agents} selectedAgent={selectedAgent} setSelectedAgent={setSelectedAgent} onAssign={assignAgent} busy={busy} search={search} setSearch={setSearch} filter={filter} setFilter={setFilter} onRefresh={() => refresh('admin', session.user.id)}/>}
              {role === 'admin' && page === 'requests' && <AdminServiceRequests requests={serviceRequests} busy={busy} onQuote={sendServiceQuote}/>}
              {role === 'admin' && page === 'payments' && <PaymentReview orders={orders.filter(o => o.payment_status === 'submitted' || o.balance_payment_status === 'submitted')} notes={reviewNotes} setNotes={setReviewNotes} onOpen={openReceipt} onReview={reviewPayment} busy={busy} onBack={() => setPage('requests')}/>}
              {role === 'admin' && page === 'agents' && <AgentManagement agents={agents} email={agentEmail} setEmail={setAgentEmail} phone={agentPhone} setPhone={setAgentPhone} onAdd={addAgent} onToggle={toggleAgent} busy={busy}/>}
              {role === 'admin' && page === 'tracking' && <LiveTracking orders={orders.filter(o => ['assigned','agent_en_route_pickup','picked_up','in_transit'].includes(o.status))} agents={agents} locations={locations}/>}
              {role === 'admin' && page === 'settings' && <SettingsPanel settings={settings} setSettings={setSettings} onSave={saveSettings} busy={busy}/>}
              {role === 'admin' && page === 'chat' && <AdminChatPanel messages={chatMessages} selectedCustomer={chatRecipientId} setSelectedCustomer={setChatRecipientId} draft={chatDraft} setDraft={setChatDraft} imageFile={chatImageFile} setImageFile={setChatImageFile} onSend={sendChatMessage} busy={busy} orders={orders} reviewNotes={reviewNotes} setReviewNotes={setReviewNotes} onReview={reviewPayment}/>}
            </div>
            <footer className="workspace-footer"><span>© {new Date().getFullYear()} YOYA Delivery</span><span><span className="online-dot"/> Connected to YOYA services</span></footer>
          </section>
        </div>
      )}
      {receiptPreview && <div className="receipt-preview-backdrop" role="dialog" aria-modal="true" aria-label="Payment receipt preview" onMouseDown={e => { if (e.target === e.currentTarget) setReceiptPreview(null) }}><section className="receipt-preview-modal"><header className="receipt-preview-header"><div className="receipt-preview-brand"><span><ShieldCheck size={19}/></span><div><small>YOYA FINANCE / SECURE REVIEW</small><h2>{receiptPreview.title}</h2></div></div><button className="receipt-preview-close" onClick={() => setReceiptPreview(null)} aria-label="Close receipt preview"><X size={19}/></button></header><div className="receipt-preview-stage">{receiptPreview.isPdf?<iframe src={receiptPreview.url} title="Bank payment receipt PDF"/>:<img src={receiptPreview.url} alt="Customer bank payment receipt"/>}</div><footer className="receipt-preview-footer"><span><ShieldCheck size={15}/> Private receipt · Review before approving</span><div><a className="btn-outline" href={receiptPreview.url} target="_blank" rel="noreferrer"><ExternalLink size={14}/> Open original</a><button className="btn-primary" onClick={() => setReceiptPreview(null)}><ArrowLeft size={15}/> Back to payment review</button></div></footer></section></div>}
      {authOpen && <div className="modal-backdrop yoya-auth-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setAuthOpen(false) }}><section className="auth-modal yoya-auth-modal"><aside className="auth-visual"><a className="brand-lockup" href="#home"><span className="brand-truck-mark"><Truck size={25} strokeWidth={2.4}/></span><span className="brand-word">YOYA<span>DELIVERY</span></span></a><span className="auth-visual-kicker">YOUR CITY. YOUR DELIVERY PARTNER.</span><h2>Good things<br/>are on the way.</h2><p>Local shopping and reliable delivery, brought together in one simple service.</p><div className="auth-visual-art"><span className="auth-orbit auth-orbit-one"/><span className="auth-orbit auth-orbit-two"/><span className="auth-cube"><Package size={48}/></span><span className="auth-truck"><Truck size={35}/></span><span className="auth-art-pin"><MapPin size={19}/></span></div><small>One request. A clear plan. A reliable handover.</small></aside><div className="auth-form-side"><button className="modal-close" onClick={() => setAuthOpen(false)} aria-label="Close"><X size={18}/></button><span className="eyebrow-small">WELCOME TO YOYA</span><h2>{authMode === 'signup' ? 'Create your account' : 'Welcome back'}</h2><p className="auth-intro">{authMode === 'signup' ? 'Sign up to arrange deliveries across town.' : 'Log in to your YOYA workspace.'}</p><form onSubmit={submitAuth}>{authMode === 'signup' && <label>Full name<input value={fullName} onChange={e => setFullName(e.target.value)} required autoComplete="name"/></label>}<label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="email"/></label><label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}/></label>{error && <p className="auth-error">{error}</p>}{notice && <p className="auth-notice">{notice}</p>}<button className="btn-primary btn-wide" disabled={authBusy}>{authBusy ? 'Please wait…' : authMode === 'signup' ? 'Create account' : 'Log in'} <ArrowRight size={16}/></button></form><p className="auth-switch">{authMode === 'signup' ? 'Already have an account?' : 'New to YOYA?'} <button onClick={() => { setAuthMode(authMode === 'signup' ? 'signin' : 'signup'); setError(''); setNotice('') }}>{authMode === 'signup' ? 'Log in' : 'Create account'}</button></p><p className="auth-legal">By continuing, you agree to use YOYA responsibly and provide accurate delivery details.</p></div></section></div>}
      {toast && <div className="toast"><CheckCircle2 size={16}/>{toast}</div>}
    </main>
  )
}

function Landing({ onLogin, onSignup }: { onLogin: () => void; onSignup: () => void }) {
  return <div className="landing-shell yoya-landing">
    <header className="landing-nav">
      <a className="brand-lockup yoya-brand-enter" href="#home" aria-label="YOYA Delivery home"><span className="brand-truck-mark"><Truck size={27} strokeWidth={2.4}/></span><span className="brand-word yoya-word-reveal">YOYA<span>DELIVERY</span></span></a>
      <nav aria-label="Main navigation"><a href="#services">Services</a><a href="#process">How it works</a><a href="#business">Business</a><a href="#about">About YOYA</a></nav>
      <div className="landing-nav-actions"><button className="btn-quiet" onClick={onLogin}>Log in</button><button className="btn-primary btn-small" onClick={onSignup}>Get started <ArrowRight size={15}/></button></div>
    </header>
    <section className="landing-hero yoya-hero" id="home">
      <div className="hero-copy yoya-hero-copy">
        <span className="eyebrow-small"><i/> YOUR CITY. YOUR DELIVERY PARTNER.</span>
        <h1>From anywhere.<br/><em>To right where it matters.</em></h1>
        <p>Need something bought, picked up or delivered? YOYA brings local shopping and reliable delivery together in one simple service.</p>
        <div className="hero-cta"><button className="btn-primary" onClick={onSignup}>Request a delivery <ArrowRight size={16}/></button><a className="btn-text" href="#process">See how it works <ChevronDown size={15}/></a></div>
        <div className="hero-proof"><span><ShieldCheck size={16}/> Careful handling</span><span><Navigation size={16}/> Route-based delivery</span><span><Activity size={16}/> Delivery updates</span></div>
      </div>
      <div className="hero-art yoya-hero-art" aria-label="Illustration of a YOYA delivery package travelling across the city">
        <div className="yoya-art-orbit orbit-one"/><div className="yoya-art-orbit orbit-two"/>
        <div className="yoya-art-route"><span/><span/><span/><span/></div>
        <div className="yoya-art-city city-back"><i/><i/><i/><i/><i/></div>
        <div className="yoya-art-platform"/>
        <div className="yoya-art-cube"><div className="cube-top"/><div className="cube-side"/><div className="cube-front"><span>Y</span><small>YOYA</small></div></div>
        <div className="yoya-art-scooter"><Bike size={57}/></div>
        <div className="yoya-float-card float-status"><span className="float-check"><CheckCircle2 size={17}/></span><span><b>Delivery confirmed</b><small>We're on the way</small></span></div>
        <div className="yoya-float-card float-route"><MapPin size={17}/><span><b>Pickup to destination</b><small>One smooth journey</small></span></div>
        <span className="yoya-art-spark spark-a">✦</span><span className="yoya-art-spark spark-b">✧</span>
      </div>
    </section>
    <section className="landing-band yoya-benefit-band"><div><strong>Buy for me.</strong><span>We source the item you need.</span></div><div><strong>Collect for me.</strong><span>We pick up from another person.</span></div><div><strong>Send it.</strong><span>We take it to its destination.</span></div></section>
    <section className="landing-section yoya-service-section" id="services">
      <div className="section-title"><span className="eyebrow-small">ONE PLATFORM. MANY WAYS.</span><h2>Whatever needs moving,<br/>we make it easier.</h2><p>From a hot meal to an important package, start with what you need.</p></div>
      <div className="category-cards yoya-category-cards">
        <article className="yoya-service-card service-food"><div className="service-visual"><span className="service-visual-disc"/><ShoppingBag size={42}/><i className="visual-spark">✦</i></div><span className="service-index">01 / BUY & DELIVER</span><h3>Food & everyday shopping</h3><p>Ask YOYA to buy meals, groceries, fruit or something from a local shop.</p></article>
        <article className="yoya-service-card service-parcel"><div className="service-visual"><span className="service-visual-disc"/><Package size={43}/><i className="visual-spark">✦</i></div><span className="service-index">02 / COLLECT & DELIVER</span><h3>Packages & personal items</h3><p>We collect an item from someone and deliver it to the person you choose.</p></article>
        <article className="yoya-service-card service-express"><div className="service-visual"><span className="service-visual-disc"/><Truck size={45}/><i className="visual-spark">✦</i></div><span className="service-index">03 / EXPRESS</span><h3>City-to-city delivery</h3><p>Send packages between cities with a dedicated express service.</p></article>
        <article className="yoya-service-card service-docs"><div className="service-visual"><span className="service-visual-disc"/><FileText size={42}/><i className="visual-spark">✦</i></div><span className="service-index">04 / HANDLE WITH CARE</span><h3>Documents & essentials</h3><p>Move letters, forgotten items and other important everyday things.</p></article>
      </div>
    </section>
    <section className="process-section yoya-process-section" id="process">
      <div className="section-title"><span className="eyebrow-small">SIMPLE FROM THE START</span><h2>Four steps. We'll take it from here.</h2><p>Clear communication from your first request to final handover.</p></div>
      <div className="process-grid yoya-process-grid">
        <article><b>01</b><span><ClipboardList/></span><h3>Tell us what you need</h3><p>Describe the item, where to collect it and who should receive it.</p></article>
        <article><b>02</b><span><CircleDollarSign/></span><h3>Review your quotation</h3><p>YOYA confirms the details and sends the price before you pay.</p></article>
        <article><b>03</b><span><Bike/></span><h3>We arrange the delivery</h3><p>Our team coordinates the purchase or collection and assigns an agent.</p></article>
        <article><b>04</b><span><Navigation/></span><h3>Follow the progress</h3><p>See delivery updates and stay connected with the YOYA team.</p></article>
      </div>
    </section>
    <section className="yoya-business-section" id="business"><div className="business-visual"><div className="business-visual-glow"/><div className="business-visual-box"><Package size={58}/></div><div className="business-visual-card"><Activity size={17}/><span><b>More reach for your business</b><small>Local deliveries, coordinated simply</small></span></div></div><div className="business-copy"><span className="eyebrow-small">FOR LOCAL BUSINESSES</span><h2>Spend more time serving customers.</h2><p>YOYA can help restaurants, shops and growing businesses coordinate local orders and deliveries without building their own delivery fleet.</p><button className="btn-primary" onClick={onSignup}>Get started with YOYA <ArrowRight size={16}/></button></div></section>
    <section className="landing-bottom yoya-final-cta" id="about"><div><span className="eyebrow-small">YOYA DELIVERY</span><h2>Your day moves better<br/>when delivery is simple.</h2><p>One request. A clear plan. A reliable handover.</p></div><button className="btn-primary" onClick={onSignup}>Start a request <ArrowRight size={16}/></button></section>
    <footer className="landing-footer yoya-footer"><a className="brand-lockup" href="#home"><span className="brand-truck-mark"><Truck size={24} strokeWidth={2.4}/></span><span className="brand-word">YOYA<span>DELIVERY</span></span></a><span>Local delivery, made simple.</span><span>© {new Date().getFullYear()} YOYA Delivery</span></footer>
  </div>
}
function CustomerOverview({ orders, onNew, onOrders, onMarket, onLive, liveEnabled, busy, settings, onUpload }: any) {
  const active = orders.filter((o: Order) => !['delivered','cancelled'].includes(o.status))
  const categories = [
    { name: 'Food & meals', detail: 'Restaurant meals and snacks', icon: ShoppingBag },
    { name: 'Groceries', detail: 'Everyday essentials', icon: ShoppingBasket },
    { name: 'Fashion & items', detail: 'Clothing and accessories', icon: Package },
    { name: 'Perfume & beauty', detail: 'Personal care and gifts', icon: Store },
  ]
  return <>
    <div className="welcome-row"><div><span className="eyebrow-small">YOUR YOYA ACCOUNT</span><h2>Let's get it moving.</h2><p>Arrange a pickup, follow your deliveries and stay updated.</p></div><button className="btn-primary" onClick={onNew}><Plus size={17}/> Request a service</button></div>
    <div className="metric-grid three"><Metric icon={Package} label="Total deliveries" value={orders.length}/><Metric icon={Activity} label="In progress" value={active.length}/><Metric icon={CheckCircle2} label="Completed" value={orders.filter((o: Order)=>o.status==='delivered').length}/></div>
    <div className="section-row"><div><h3>Explore YOYA Market</h3><p>Discover food, essentials and local products. Shopping is coming soon.</p></div><button className="btn-link" onClick={onMarket}>Explore <ArrowRight size={15}/></button></div>
    <div className="market-preview-grid">{categories.map(({name,detail,icon:Icon})=><button key={name} className="market-preview-card" onClick={onMarket}><span><Icon size={21}/></span><b>{name}</b><small>{detail}</small><em>Coming soon</em></button>)}</div>
    <div className="section-row"><div><h3>Recent deliveries</h3><p>Your latest requests and updates.</p></div><button className="btn-link" onClick={onOrders}>View all <ArrowRight size={15}/></button></div>
    {orders.length ? <div className="order-cards">{orders.slice(0,4).map((o:Order)=><OrderCard key={o.id} order={o} role="customer" onUpload={onUpload} settings={settings} onLive={onLive} liveEnabled={liveEnabled} busy={busy}/>)}</div> : <EmptyState icon={Package} title="No deliveries yet" text="Your delivery requests will appear here." action="Request your first service" onClick={onNew}/>}
  </>
}
function ChatComposer({draft,setDraft,imageFile,setImageFile,onSend,busy,placeholder='Write a message…'}:any) {
  const previewUrl = useMemo(() => imageFile ? URL.createObjectURL(imageFile) : '', [imageFile])
  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl) }, [previewUrl])
  return <div className="yoya-chat-composer-wrap">
    {imageFile&&<div className="chat-attachment-preview"><img src={previewUrl} alt="Selected attachment"/><span>{imageFile.name}</span><button type="button" onClick={()=>setImageFile(null)} aria-label="Remove image"><X size={15}/></button></div>}
    <form className="yoya-chat-composer" onSubmit={onSend}>
      <label className="chat-attach-btn" title="Attach an image"><Upload size={19}/><input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e=>setImageFile(e.target.files?.[0]||null)}/></label>
      <textarea value={draft} onChange={e=>setDraft(e.target.value)} placeholder={placeholder} maxLength={2000} rows={1} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();if((draft.trim()||imageFile)&&busy!=='chat-send')e.currentTarget.form?.requestSubmit()}}}/>
      <button className="chat-send-btn" disabled={busy==='chat-send'||(!draft.trim()&&!imageFile)} aria-label="Send message">{busy==='chat-send'?<span className="chat-send-spinner"/>:<Send size={18}/>}</button>
    </form>
    <small className="chat-composer-hint">YOYA Support · Images up to 8 MB · JPG, PNG or WEBP</small>
  </div>
}
function ChatPanel({messages,userId,draft,setDraft,imageFile,setImageFile,onSend,onShareLocation,busy,requests,onAccept}:any) {
  return <section className="chat-panel chat-fullscreen">
    <header className="chat-screen-header"><span className="chat-support-avatar"><MessageCircle size={19}/></span><div><b>YOYA Support</b><small><i/> Typically replies as soon as possible</small></div><button type="button" className="chat-gps-action" onClick={onShareLocation} disabled={busy==='chat-location'}><MapPin size={15}/>{busy==='chat-location'?'Sharing…':'Share location'}</button></header>
    <div className="chat-thread">{messages.map((m:any)=>{
      const quoteRequest=m.sender_role==='admin'&&m.message_type==='system'?requests.find((r:any)=>['quote_sent','accepted'].includes(r.status)&&m.body?.includes('#'+shortId(r.id))):null
      return <article key={m.id} className={m.sender_id===userId?'chat-message own':'chat-message'}><span className="chat-sender">{m.sender_role==='admin'?'YOYA Support':'You'}</span>{m.message_type==='location'?<div className="chat-location"><MapPin size={17}/><span><b>GPS location shared</b><small>{Number(m.latitude).toFixed(5)}, {Number(m.longitude).toFixed(5)} · ±{Math.round(m.location_accuracy_m||0)}m</small><a href={mapUrl(m.latitude,m.longitude)} target="_blank" rel="noreferrer">Open location <ExternalLink size={12}/></a></span></div>:quoteRequest?<div className="chat-quote-card"><span className="eyebrow-small">YOYA PRICE QUOTATION</span><h3>Your delivery price is ready</h3><p>Request #{shortId(quoteRequest.id)} · {quoteRequest.item_description}</p><div className="quote-total"><small>Total to pay now</small><strong>{money(quoteRequest.quote_total_etb)}</strong></div><p>Review the full price breakdown and bank details, then continue to the secure payment page to upload your receipt.</p><button className="btn-primary" disabled={busy==='accept-'+quoteRequest.id} onClick={()=>onAccept(quoteRequest)}>{busy==='accept-'+quoteRequest.id?'Opening payment…':'Review quotation & continue to payment'} <ArrowRight size={15}/></button></div>:['image','payment_receipt'].includes(m.message_type)?<><p>{m.message_type==='payment_receipt'?'Payment receipt shared with YOYA Support.':''}</p>{m.image_url?<a className="chat-image-link" href={m.image_url} target="_blank" rel="noreferrer"><img className="chat-image-message" src={m.image_url} alt={m.message_type==='payment_receipt'?'Payment receipt':'Image attachment'}/></a>:<small>Image unavailable</small>}</>:<p>{m.body}</p>}<time>{formatDate(m.created_at)}</time></article>
    })}</div>
    <ChatComposer draft={draft} setDraft={setDraft} imageFile={imageFile} setImageFile={setImageFile} onSend={onSend} busy={busy} placeholder="Message YOYA…"/>
  </section>
}
function AdminChatPanel({messages,selectedCustomer,setSelectedCustomer,draft,setDraft,imageFile,setImageFile,onSend,busy,orders,reviewNotes,setReviewNotes,onReview}:any) {
  const customerIds=[...new Set(messages.map((m:any)=>m.customer_id))]
  const current=messages.filter((m:any)=>m.customer_id===selectedCustomer)
  return <section className="chat-panel chat-fullscreen admin-chat-fullscreen">
    <aside className="chat-customers"><b>Conversations</b>{customerIds.map((id:any)=><button key={id} className={selectedCustomer===id?'active':''} onClick={()=>setSelectedCustomer(id)}><UserCircle size={18}/><span>Customer {shortId(id)}</span><small>{messages.filter((m:any)=>m.customer_id===id).length} messages</small></button>)}</aside>
    <div className="admin-chat-main">{selectedCustomer?<><header className="chat-screen-header"><span className="chat-support-avatar"><UserCircle size={19}/></span><div><b>Customer {shortId(selectedCustomer)}</b><small><i/> YOYA support conversation</small></div></header><div className="chat-thread">{current.map((m:any)=>{
      const receiptOrder=m.message_type==='payment_receipt'?orders.find((o:Order)=>o.customer_id===m.customer_id&&(o.payment_receipt_path===m.body||o.balance_payment_receipt_path===m.body)):null
      const isBalance=!!receiptOrder&&receiptOrder.balance_payment_receipt_path===m.body
      const waiting=!!receiptOrder&&(isBalance?receiptOrder.balance_payment_status==='submitted':receiptOrder.payment_status==='submitted')
      return <article key={m.id} className={m.sender_role==='admin'?'chat-message own':'chat-message'}><span className="chat-sender">{m.sender_role==='admin'?'YOYA Support':'Customer '+shortId(m.customer_id)}</span>{m.message_type==='location'?<div className="chat-location"><MapPin size={17}/><span><b>Customer GPS location</b><small>{Number(m.latitude).toFixed(5)}, {Number(m.longitude).toFixed(5)}</small><a href={mapUrl(m.latitude,m.longitude)} target="_blank" rel="noreferrer">Open map <ExternalLink size={12}/></a></span></div>:['image','payment_receipt'].includes(m.message_type)?<>{m.message_type==='payment_receipt'&&<p>Customer submitted a {isBalance?'final balance':'payment'} receipt.</p>}{m.image_url?<a className="chat-image-link" href={m.image_url} target="_blank" rel="noreferrer"><img className="chat-image-message" src={m.image_url} alt={m.message_type==='payment_receipt'?'Payment receipt':'Image attachment'}/></a>:<small>Image unavailable</small>}{waiting&&receiptOrder&&<div className="review-actions chat-payment-actions"><textarea value={reviewNotes[receiptOrder.id]||''} onChange={e=>setReviewNotes((v:any)=>({...v,[receiptOrder.id]:e.target.value}))} placeholder="Optional review note (required if rejecting)" rows={2}/><button className="btn-danger" disabled={busy==='review-'+receiptOrder.id||!reviewNotes[receiptOrder.id]?.trim()} onClick={()=>onReview(receiptOrder,false,isBalance)}><X size={15}/> Reject receipt</button><button className="btn-primary" disabled={busy==='review-'+receiptOrder.id} onClick={()=>onReview(receiptOrder,true,isBalance)}><Check size={15}/> Approve payment</button></div>}</>:<p>{m.body}</p>}<time>{formatDate(m.created_at)}</time></article>
    })}</div><ChatComposer draft={draft} setDraft={setDraft} imageFile={imageFile} setImageFile={setImageFile} onSend={onSend} busy={busy} placeholder="Reply to customer…" admin/> </>:<EmptyState icon={MessageCircle} title="Choose a conversation" text="Customer messages and shared locations will appear here."/>}</div>
  </section>
}
function AccountPanel({name,email,onSignOut}:any) {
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

function LanguagePanel({language,onChange}:any){return <section className="panel-card language-panel"><span className="eyebrow-small">YOYA PREFERENCES</span><h2>Choose your language</h2><p>Change the interface language on this device.</p><div className="language-options">{[{id:'en',label:'English',sub:'English interface'},{id:'am',label:'Amharic',sub:'የአማርኛ በይነገጽ'},{id:'om',label:'Afaan Oromo',sub:'Afaan Oromoo'}].map(x=><button key={x.id} className={language===x.id?'language-choice active':'language-choice'} onClick={()=>onChange(x.id)}><span><b>{x.label}</b><small>{x.sub}</small></span><span className="language-check">{language===x.id?'✓':''}</span></button>)}</div><p className="language-footnote">Language changes are saved on this device.</p></section>}
function CustomerServiceRequests({requests,busy,onAccept}:any){return <section className="panel-card service-request-list"><div className="section-row"><div><h3>My service requests</h3><p>Quotes and progress from YOYA.</p></div></div>{requests.length?requests.map((r:any)=><article className="service-request-card" key={r.id}><div className="order-head"><div><span className="order-ref">REQUEST #{shortId(r.id)}</span><h3>{r.item_description}</h3><small>{r.service_type.replaceAll('_',' ')} · {formatDate(r.created_at)}</small></div><Status value={r.status}/></div>{r.status==='quote_sent'?<div className="quote-summary"><div><small>Item price</small><b>{money(r.product_price_etb)}</b></div><div><small>Your 50% share</small><b>{money(r.customer_contribution_etb)}</b></div><div><small>Delivery</small><b>{money(r.delivery_fee_etb)}</b></div><div className="quote-total"><small>Total due</small><strong>{money(r.quote_total_etb)}</strong></div><p>{r.service_type==='buy_and_deliver'?`Pay ${money(r.customer_contribution_etb)} (50% of the product) plus delivery now. The remaining ${money(Math.max(0,Number(r.product_price_etb||0)-Number(r.customer_contribution_etb||0)))} is due after delivery.`:'This quotation covers the delivery service.'} {r.quote_note||''}</p><button className="btn-primary" disabled={busy==='accept-'+r.id} onClick={()=>onAccept(r)}>Accept quotation <ArrowRight size={15}/></button></div>:<p className="muted-copy">{r.status==='submitted'?'YOYA is reviewing your request. Your quotation will appear here and in Chat.':r.status==='accepted'?'Quotation accepted. Open Deliveries to view your payment page and upload your receipt.':'Status: '+r.status}</p>}</article>):<EmptyState icon={ClipboardList} title="No service requests yet" text="Your buy, collect and express requests will appear here."/>}</section>}
function InlineRouteMap({pickup,destination,label='Delivery route'}:any){if(!pickup||!destination||!Number.isFinite(pickup.lat)||!Number.isFinite(destination.lat))return null;return <div className="inline-route-map"><div><MapPin size={15}/><b>{label}</b><span>In-app route preview</span></div><iframe title={label} loading="lazy" src={'https://maps.google.com/maps?saddr='+pickup.lat+','+pickup.lng+'&daddr='+destination.lat+','+destination.lng+'&output=embed'}/></div>}
function notifyAdminRouteError(message:string){window.alert(message)}
function AdminServiceRequests({requests,busy,onQuote}:any){return <><div className="welcome-row"><div><span className="eyebrow-small">CUSTOMER REQUESTS</span><h2>Review and quote services.</h2><p>Confirm pickup and destination map points. YOYA calculates road distance automatically at 4 ETB per metre.</p></div></div>{requests.length?<div className="service-request-list">{requests.map((r:any)=><AdminServiceRequestCard key={r.id} request={r} busy={busy} onQuote={onQuote}/>)}</div>:<EmptyState icon={ClipboardList} title="No new service requests" text="Customer requests will arrive here."/>}</>}
function AdminServiceRequestCard({request:r,busy,onQuote}:any){
  const [product,setProduct]=useState(r.product_price_etb==null?'':String(r.product_price_etb));
  const [note,setNote]=useState(r.quote_note||'');
  const [calculating,setCalculating]=useState(false);
  const isBuy=r.service_type==='buy_and_deliver';
  const canQuote=r.destination_lat!=null&&r.destination_lng!=null;
  const calculateAndQuote=async()=>{
    if(!canQuote)return notifyAdminRouteError('Customer has not shared a delivery map pin yet.');
    if(isBuy&&(!product.trim()||!Number.isFinite(Number(product))||Number(product)<0))return notifyAdminRouteError('Enter a valid confirmed product price first.');
    const destination={lat:Number(r.destination_lat),lng:Number(r.destination_lng)};
    if(!Number.isFinite(destination.lat)||!Number.isFinite(destination.lng)||destination.lat<3||destination.lat>15||destination.lng<33||destination.lng>48)return notifyAdminRouteError('This customer pin is invalid or outside Ethiopia. Do not send a quotation. Ask the customer to share their current GPS location again.');
    setCalculating(true);
    try{
      const officePoint=YOYA_OFFICE_POINT;
      await onQuote(r,Number(product),note,officePoint,destination);
    }catch(e){notifyAdminRouteError(e instanceof Error?e.message:'Could not calculate the route.');}
    finally{setCalculating(false);}
  };
  return <article className="panel-card service-request-card">
    <div className="order-head"><div><span className="order-ref">#{shortId(r.id)} · {r.service_type.replaceAll('_',' ')}</span><h3>{r.item_description}</h3><small>{formatDate(r.created_at)} · Customer {shortId(r.customer_id)}</small></div><Status value={r.status}/></div>
    <div className="service-request-details">
      <p><b>Customer phone:</b> <a href={'tel:'+r.customer_phone}>{r.customer_phone||'Not provided'}</a></p>
      <p><b>Recipient:</b> {r.recipient_name} · <a href={'tel:'+r.recipient_phone}>{r.recipient_phone}</a></p>
      {r.seller_name&&<p><b>Seller / pickup:</b> {r.seller_name} · {r.seller_phone?<a href={'tel:'+r.seller_phone}>{r.seller_phone}</a>:'No seller phone provided'}</p>}
      {r.pickup_note&&<p><b>Pickup instructions:</b> {r.pickup_note}</p>}
      {r.customer_note&&<p><b>Delivery directions:</b> {r.customer_note}</p>}
      {canQuote?<div className="request-map-action"><p><b>Customer delivery pin received</b> · {Number.isFinite(Number(r.destination_accuracy_m))? `GPS accuracy ±${Math.round(Number(r.destination_accuracy_m))} m`:'GPS accuracy not provided'}</p><iframe className="request-map-frame" title={'Customer delivery pin '+shortId(r.id)} loading="lazy" src={'https://maps.google.com/maps?q='+r.destination_lat+','+r.destination_lng+'&z=16&output=embed'}/><a className="btn-secondary btn-small" href={mapUrl(r.destination_lat,r.destination_lng)} target="_blank" rel="noreferrer">Open customer pin in Maps <ExternalLink size={13}/></a></div>:<div className="notice-line"><MapPin size={15}/> Waiting for the customer's shared delivery map pin. Ask them to share location in Chat.</div>}
      {r.route_distance_m!=null&&<div className="quote-total"><small>Calculated road distance</small><strong>{Number(r.route_distance_m).toLocaleString()} metres</strong><small>Delivery fee: {money(Number(r.delivery_fee_etb||0))} · 4 ETB per metre</small></div>}
      {r.origin_city&&<p><b>City route:</b> {r.origin_city} → {r.destination_city}</p>}
    </div>
    {r.service_type==='express_city_to_city'&&<div className="notice-line"><AlertTriangle size={15}/> Express pricing is pending. The 4 ETB/metre local-city formula does not apply to this service yet.</div>}
    {r.service_type!=='express_city_to_city'&&['submitted','quote_sent'].includes(r.status)&&<form className="quote-editor" onSubmit={e=>{e.preventDefault();calculateAndQuote();}}>
      <div className="quote-coordinates"><b>Automatic route & distance</b><small>YOYA always uses its saved office pin (J6PQ+G9G, Bule Hora) as the starting point and the customer's shared map pin as the destination. The admin computer does not need GPS. Road distance and delivery price are calculated automatically.</small>
        <button type="button" className="btn-secondary btn-small" disabled={!canQuote||calculating||busy==='quote-'+r.id} onClick={calculateAndQuote}><MapPin size={15}/>{calculating||busy==='quote-'+r.id?'Calculating road distance…':'Calculate route from YOYA office'}</button>
      </div>
      {isBuy&&<label>Confirmed product price (ETB)<input type="number" min="0" step="0.01" value={product} onChange={e=>setProduct(e.target.value)} required/></label>}
      <label className="full-field">Quote note<input value={note} onChange={e=>setNote(e.target.value)} placeholder="Seller confirmation, pickup instructions, timing…"/></label>
      <div className="quote-total full-field"><small>Delivery price is automatic</small><strong>4 ETB × actual road metres</strong><small>{isBuy?'Customer pays 50% of product price + delivery fee. YOYA covers the other 50%.':'Customer pays the delivery fee calculated from the road route.'}</small></div>
      <button className="btn-primary" disabled={!canQuote||calculating||busy==='quote-'+r.id||Number(product)<0}>{calculating||busy==='quote-'+r.id?'Calculating route & sending…':'Calculate distance & send quotation'} <Send size={15}/></button>
    </form>}
  </article>
}

function Metric({icon:Icon,label,value}:any){return <div className="metric-card"><span><Icon size={18}/></span><div><small>{label}</small><strong>{value ?? '—'}</strong></div></div>}
function EmptyState({icon:Icon,title,text,action,onClick}:any){return <div className="empty-state"><span><Icon size={25}/></span><h3>{title}</h3><p>{text}</p>{action&&<button className="btn-primary btn-small" onClick={onClick}>{action} <ArrowRight size={14}/></button>}</div>}
function PaymentCheckout({order:o,settings,onUpload,busy,mode='deposit'}:any){
  const [file,setFile]=useState<File|null>(null)
  const [copied,setCopied]=useState('')
  const [uploadMessage,setUploadMessage]=useState('')
  const upfront=Math.max(0,Number(o.product_price_etb||0)-Number(o.product_balance_due_etb||0))
  const delivery=Math.max(0,Number(o.total_price_etb||0)-upfront)
  const isBalance=mode==='balance'
  const hasProduct=Number(o.product_price_etb||0)>0
  const existingReceiptPath=isBalance?o.balance_payment_receipt_path:o.payment_receipt_path
  const receiptAlreadySubmitted=(isBalance?o.balance_payment_status:o.payment_status)==='submitted'&&!!existingReceiptPath
  const paymentUnavailable=!settings?.bank_name?.trim()||!settings?.account_name?.trim()||!settings?.account_number||!/^[0-9]{6,}$/.test(String(settings.account_number).replace(/\s/g,''))||/demo|test/i.test([settings?.bank_name,settings?.account_name].join(' '))||/^0+$/.test(String(settings?.account_number||''))
  const copy=async(label:string,value:string)=>{try{await navigator.clipboard.writeText(value);setCopied(label);window.setTimeout(()=>setCopied(''),1800)}catch{setCopied('Copy unavailable')}}
  const submitReceipt=async()=>{if((!file&&!receiptAlreadySubmitted)||paymentUnavailable||busy==='receipt-'+o.id)return;setUploadMessage(receiptAlreadySubmitted?'Sharing saved receipt with YOYA Support…':'Uploading receipt…');const ok=await onUpload(o,file||undefined,isBalance);if(!ok)setUploadMessage('Could not finish. Check the error notification and try again.')}
  return <section className="payment-checkout">
    <div className="payment-checkout-top"><span className="payment-chip">YOYA SECURE CHECKOUT</span><span className="payment-card-mark">YOYA</span><h3>{isBalance?'Pay the remaining product balance':'Complete your first payment'}</h3><p>{isBalance?'Your item has been marked delivered. Pay the remaining 50% product balance to complete the purchase.':'Pay the 50% product deposit and the delivery fee now. Pay the remaining product balance after you receive your item.'}</p></div>
    <div className="payment-breakdown">{isBalance?<><div><span>Full product price</span><b>{money(o.product_price_etb)}</b></div><div><span>First 50% deposit · already paid</span><b>{money(upfront)}</b></div><div className="payment-pay-now"><span>FINAL PRODUCT BALANCE · PAY NOW</span><strong>{money(o.product_balance_due_etb)}</strong></div></>:hasProduct?<><div><span>Full product price</span><b>{money(o.product_price_etb)}</b></div><div><span>Product deposit · 50%</span><b>{money(upfront)}</b></div><div><span>Road delivery fee</span><b>{money(delivery)}</b></div><div className="payment-pay-now"><span>PAY NOW</span><strong>{money(o.total_price_etb)}</strong></div><div className="payment-balance"><span>Remaining 50% · after delivery</span><b>{money(o.product_balance_due_etb)}</b></div></>:<><div><span>Road delivery fee</span><b>{money(o.total_price_etb)}</b></div><div className="payment-pay-now"><span>PAY NOW</span><strong>{money(o.total_price_etb)}</strong></div></>}</div>
    <div className="payment-bank-details"><div className="payment-bank-heading"><div><small>TRANSFER TO YOYA</small><h4>Bank account</h4></div><Wallet size={20}/></div>
      {paymentUnavailable?<div className="payment-demo-warning"><AlertTriangle size={17}/> Bank transfer details are not available yet. Please contact YOYA Support before making a transfer. Do not send money until verified account details are shown here.</div>:<>
        <div className="payment-bank-row"><span>Bank</span><b>{settings.bank_name}</b><button type="button" onClick={()=>copy('bank',String(settings.bank_name))}>{copied==='bank'?'Copied':'Copy'}</button></div>
        <div className="payment-bank-row"><span>Account name</span><b>{settings.account_name}</b><button type="button" onClick={()=>copy('name',String(settings.account_name))}>{copied==='name'?'Copied':'Copy'}</button></div>
        <div className="payment-bank-row"><span>Account number</span><b>{settings.account_number}</b><button type="button" onClick={()=>copy('account',String(settings.account_number))}>{copied==='account'?'Copied':'Copy'}</button></div>
      </>}
    </div>
    <div className="payment-upload-area">
      <label className="payment-file-label" htmlFor={'payment-receipt-'+o.id}><Upload size={17}/><span>{file?file.name:'Choose receipt image or PDF'}</span><input id={'payment-receipt-'+o.id} className="payment-file-input" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e=>{const selected=e.target.files?.[0]||null;setFile(selected);setUploadMessage('');if(selected&&selected.size>5*1024*1024){setFile(null);setUploadMessage('File is larger than 5 MB. Choose a smaller receipt.')}}}/></label>
      {file&&<small className="payment-selected-file">{(file.size/1024/1024).toFixed(2)} MB · Ready to upload</small>}{receiptAlreadySubmitted&&!file&&<small className="payment-selected-file">Receipt already submitted · Ready to share with YOYA Support</small>}
      <button type="button" className="btn-primary payment-submit" disabled={(!file&&!receiptAlreadySubmitted)||paymentUnavailable||busy==='receipt-'+o.id} onClick={submitReceipt}>{busy==='receipt-'+o.id?(receiptAlreadySubmitted?'Sharing receipt…':'Uploading receipt…'):receiptAlreadySubmitted?'Share receipt in Chat':"I've Paid"} <ArrowRight size={16}/></button>
      {uploadMessage&&<small className="payment-upload-status" role="status">{uploadMessage}</small>}
      <small>Choose your bank receipt, then tap “I've Paid”. YOYA Support will verify the receipt.</small>
      {o.status==='payment_rejected'&&<p className="inline-error">Previous payment was rejected. Please check the admin note and upload a corrected receipt.</p>}
    </div>
  </section>
}
function OrderList({orders,role,onUpload,busy,onLive,liveEnabled,settings}:any){return <><div className="section-row"><div><h2>Delivery history</h2><p>Your checkout, payment status and delivery progress.</p></div></div>{orders.length?<div className="order-cards">{orders.map((o:Order)=><OrderCard key={o.id} order={o} role={role} onUpload={onUpload} busy={busy} onLive={onLive} liveEnabled={liveEnabled} settings={settings}/>)}</div>:<EmptyState icon={Package} title="No matching deliveries" text="Accept a quotation to open its payment page here."/>}</>}
function OrderCard({order:o,role,onUpload,busy,onLive,liveEnabled,settings}:any){return <article className="order-card"><div className="order-head"><div><span className="order-ref">YOYA · #{shortId(o.id)}</span><h3>{o.item_description}</h3><small>{o.category} · {formatDate(o.created_at)}</small></div><Status value={o.status}/></div><div className="order-route"><div><i className="route-dot pickup-dot"/><span><small>PICKUP</small><b>{pointText(o.pickup_lat,o.pickup_lng)}</b><a href={mapUrl(o.pickup_lat,o.pickup_lng)} target="_blank" rel="noreferrer">Open map <ExternalLink size={11}/></a></span></div><div className="route-divider"/><div><i className="route-dot destination-dot"/><span><small>DESTINATION</small><b>{pointText(o.destination_lat,o.destination_lng)}</b><a href={mapUrl(o.destination_lat,o.destination_lng)} target="_blank" rel="noreferrer">Open map <ExternalLink size={11}/></a></span></div></div><InlineRouteMap pickup={{lat:o.pickup_lat,lng:o.pickup_lng}} destination={{lat:o.destination_lat,lng:o.destination_lng}} label={'Delivery route '+shortId(o.id)}/><div className="order-meta"><span><Route size={14}/>{(o.route_distance_m/1000).toFixed(1)} km</span><span><Clock3 size={14}/>{Math.max(1,Math.round(o.route_duration_s/60))} min route</span><strong>{money(o.total_price_etb)}</strong></div>{role==='customer'&&['awaiting_payment','payment_rejected'].includes(o.status)&&<PaymentCheckout order={o} settings={settings} onUpload={onUpload} busy={busy}/>} {role==='customer'&&o.status==='delivered'&&Number(o.product_balance_due_etb||0)>0&&o.balance_payment_status!=='approved'&&<PaymentCheckout order={o} settings={settings} onUpload={onUpload} busy={busy} mode="balance"/>}{role==='customer'&&<div className="order-actions">{o.payment_status==='submitted'&&<span className="soft-state"><Clock3 size={14}/> Receipt under review</span>}{['assigned','agent_en_route_pickup','picked_up','in_transit'].includes(o.status)&&<button className="btn-outline btn-small" onClick={()=>onLive(o,!liveEnabled?.[o.id])}>{liveEnabled?.[o.id]?'Stop live location':'Share live location'} <Navigation size={14}/></button>}</div>}</article>}
function Status({value}:any){const tone=value==='delivered'?'green':value==='cancelled'||value==='payment_rejected'?'red':value==='in_transit'||value==='agent_en_route_pickup'?'blue':'amber';return <span className={'status-pill '+tone}>{statusLabel[value]||value}</span>}
function AdminOverview({stats,orders,agents,onNavigate}:any){const pending=orders.filter((o:Order)=>o.payment_status==='submitted');const waiting=orders.filter((o:Order)=>o.payment_status==='approved'&&['paid','assigned'].includes(o.status));return <><div className="welcome-row"><div><span className="eyebrow-small">OPERATIONS OVERVIEW</span><h2>Keep every delivery moving.</h2><p>Review incoming requests, payments, assignments and field activity.</p></div><button className="btn-outline" onClick={()=>onNavigate('orders')}><ClipboardList size={16}/> Manage deliveries</button></div><div className="metric-grid"><Metric icon={Users} label="Registered customers" value={stats?.total_users ?? '—'}/><Metric icon={Bike} label="Active agents" value={stats?.total_agents ?? agents.filter((a:Agent)=>a.active).length}/><Metric icon={Package} label="Total deliveries" value={stats?.total_deliveries ?? orders.length}/><Metric icon={Wallet} label="Payments to review" value={pending.length}/></div><div className="admin-shortcuts"><button onClick={()=>onNavigate('requests')}><span><ClipboardList/></span><b>Service requests</b><small>Review buy, collect & express</small><ArrowRight/></button><button onClick={()=>onNavigate('payments')}><span><Wallet/></span><b>Review payments</b><small>{pending.length} awaiting review</small><ArrowRight/></button><button onClick={()=>onNavigate('orders')}><span><UserPlus/></span><b>Assign deliveries</b><small>{waiting.length} ready for assignment</small><ArrowRight/></button><button onClick={()=>onNavigate('tracking')}><span><Navigation/></span><b>Live tracking</b><small>Monitor active agent routes</small><ArrowRight/></button><button onClick={()=>onNavigate('settings')}><span><Settings/></span><b>Pricing & bank</b><small>Configure customer checkout</small><ArrowRight/></button></div><div className="section-row"><div><h3>Latest delivery requests</h3><p>Most recent customer activity.</p></div><button className="btn-link" onClick={()=>onNavigate('orders')}>All deliveries <ArrowRight size={14}/></button></div>{orders.length?<div className="table-wrap"><table><thead><tr><th>Reference</th><th>Item</th><th>Payment</th><th>Delivery status</th><th>Fee</th></tr></thead><tbody>{orders.slice(0,6).map((o:Order)=><tr key={o.id}><td>#{shortId(o.id)}</td><td>{o.item_description}</td><td><Status value={o.payment_status==='approved'?'paid':o.payment_status==='submitted'?'payment_submitted':o.payment_status}/></td><td><Status value={o.status}/></td><td>{money(o.total_price_etb)}</td></tr>)}</tbody></table></div>:<EmptyState icon={Package} title="No requests yet" text="Customer delivery requests will appear here."/>}</>}
function AdminOrders({orders,agents,selectedAgent,setSelectedAgent,onAssign,busy,search,setSearch,filter,setFilter}:any){return <><div className="section-row"><div><h2>Delivery operations</h2><p>Review all orders and assign paid requests to agents.</p></div></div><div className="toolbar"><label className="search-box"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search reference or item"/></label><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All statuses</option><option value="submitted">Payment submitted</option><option value="paid">Paid</option><option value="assigned">Assigned</option><option value="in_transit">In transit</option><option value="delivered">Delivered</option></select></div>{orders.length?<div className="order-cards">{orders.map((o:Order)=><article className="order-card admin-order" key={o.id}><div className="order-head"><div><span className="order-ref">#{shortId(o.id)} · {o.category}</span><h3>{o.item_description}</h3><small>{formatDate(o.created_at)} · Customer {shortId(o.customer_id)}</small></div><Status value={o.status}/></div><div className="order-route"><div><i className="route-dot pickup-dot"/><span><small>PICKUP</small><b>{pointText(o.pickup_lat,o.pickup_lng)}</b><a href={mapUrl(o.pickup_lat,o.pickup_lng)} target="_blank" rel="noreferrer">Open map <ExternalLink size={11}/></a></span></div><div className="route-divider"/><div><i className="route-dot destination-dot"/><span><small>DESTINATION</small><b>{pointText(o.destination_lat,o.destination_lng)}</b><a href={mapUrl(o.destination_lat,o.destination_lng)} target="_blank" rel="noreferrer">Open map <ExternalLink size={11}/></a></span></div></div><InlineRouteMap pickup={{lat:o.pickup_lat,lng:o.pickup_lng}} destination={{lat:o.destination_lat,lng:o.destination_lng}} label={'Delivery route '+shortId(o.id)}/><div className="order-meta"><span><Route size={14}/>{(o.route_distance_m/1000).toFixed(1)} km</span><span><Wallet size={14}/>{money(o.total_price_etb)}</span><span><Status value={o.payment_status==='approved'?'paid':o.payment_status}/></span>{o.balance_payment_status==='submitted'&&<span><Status value="balance_submitted"/></span>}</div>{o.payment_status==='approved'&&['paid','assigned'].includes(o.status)&&<div className="assign-row"><select value={selectedAgent[o.id]||o.assigned_agent_id||''} onChange={e=>setSelectedAgent((v:any)=>({...v,[o.id]:e.target.value}))}><option value="">Choose an active agent</option>{agents.filter((a:Agent)=>a.active).map((a:Agent)=><option key={a.user_id} value={a.user_id}>{a.display_name||shortId(a.user_id)}</option>)}</select><button className="btn-primary btn-small" disabled={busy==='assign-'+o.id} onClick={()=>onAssign(o)}><UserPlus size={14}/>{busy==='assign-'+o.id?'Assigning…':'Assign agent'}</button></div>}</article>)}</div>:<EmptyState icon={Package} title="No deliveries found" text="Try another filter or wait for new requests."/>}</>}
function PaymentReview({orders,notes,setNotes,onOpen,onReview,busy,onBack}:any){return <><div className="section-row payment-review-heading"><div><span className="eyebrow-small">FINANCE CONTROL / RECEIPT VERIFICATION</span><h2>Payment verification</h2><p>Verify each bank receipt. The second 50% is submitted after delivery.</p></div><div className="payment-review-heading-actions"><span className="count-pill">{orders.length} pending</span><button className="btn-outline payment-back-button" onClick={onBack}><ArrowLeft size={15}/> Back to delivery requests</button></div></div>{orders.length?<div className="order-cards">{orders.map((o:Order)=>{const balance=o.balance_payment_status==='submitted'&&o.payment_status!=='submitted';return <article className="order-card" key={o.id}><div className="order-head"><div><span className="order-ref">{balance?'FINAL BALANCE':'FIRST PAYMENT'} · #{shortId(o.id)}</span><h3>{o.item_description}</h3><small>{formatDate(o.created_at)} · Customer {shortId(o.customer_id)}</small></div><strong className="price-large">{money(balance?o.product_balance_due_etb:o.total_price_etb)}</strong></div><div className="review-file"><FileText size={19}/><span><b>{balance?'Remaining balance receipt':'Initial payment receipt'} uploaded</b><small>Private customer upload</small></span><button className="btn-outline btn-small" onClick={()=>onOpen(o,balance)} disabled={busy==='view-'+o.id}><Eye size={14}/> View receipt</button></div><textarea value={notes[o.id]||''} onChange={e=>setNotes((v:any)=>({...v,[o.id]:e.target.value}))} placeholder="Optional review note (required if rejecting)" rows={2}/><div className="review-actions"><button className="btn-danger" disabled={busy==='review-'+o.id||!notes[o.id]?.trim()} onClick={()=>onReview(o,false,balance)}><X size={15}/> Reject receipt</button><button className="btn-primary" disabled={busy==='review-'+o.id} onClick={()=>onReview(o,true,balance)}><Check size={15}/> Approve verified payment</button></div></article>})}</div>:<EmptyState icon={CheckCircle2} title="No payments waiting" text="New uploaded receipts will appear here for review."/>}</>}
function AgentManagement({agents,email,setEmail,phone,setPhone,onAdd,onToggle,busy}:any){return <><div className="section-row"><div><h2>Delivery agents</h2><p>Add existing YOYA accounts as agents and control their access.</p></div></div><form className="panel-card add-agent-form" onSubmit={onAdd}><div><span className="eyebrow-small">ADD AN AGENT</span><h3>Register an existing account</h3><p>The person must create a YOYA login first. Then add their registered email here.</p></div><label>Agent email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required placeholder="agent@example.com"/></label><label>Phone number<input value={phone} onChange={e=>setPhone(e.target.value)} placeholder="+251..."/></label><button className="btn-primary" disabled={busy==='agent'}><UserPlus size={15}/> Add agent</button></form><div className="agent-list">{agents.length?agents.map((a:Agent)=><div className="agent-row" key={a.user_id}><span className="agent-avatar"><Bike/></span><span className="agent-details"><b>{a.display_name||'YOYA agent'}</b><small>{a.phone||'No phone added'} · {shortId(a.user_id)}</small></span><Status value={a.active?'delivered':'cancelled'}/><button className="btn-outline btn-small" disabled={busy==='agent-'+a.user_id} onClick={()=>onToggle(a)}>{a.active?'Deactivate':'Activate'}</button></div>):<EmptyState icon={Users} title="No agents registered" text="Add an existing account to enable assignments."/>}</div></>}
function LiveTracking({orders,agents,locations}:any){return <><div className="section-row"><div><h2>Live field monitoring</h2><p>Current GPS updates from agents and customers who have enabled sharing.</p></div><span className="count-pill">{orders.length} active jobs</span></div>{orders.length?<div className="tracking-grid">{orders.map((o:Order)=>{const loc=locations[o.id]||{};const agent=agents.find((a:Agent)=>a.user_id===o.assigned_agent_id);return <article className="tracking-card" key={o.id}><div className="tracking-head"><span className="agent-avatar"><Bike/></span><span><b>{agent?.display_name||'Assigned agent'}</b><small>Order #{shortId(o.id)}</small></span><Status value={o.status}/></div><div className="tracking-coords"><div><small>AGENT GPS</small><b>{loc.agent?pointText(loc.agent.lat,loc.agent.lng):'Waiting for GPS update'}</b>{loc.agent&&<a href={mapUrl(loc.agent.lat,loc.agent.lng)} target="_blank" rel="noreferrer">Locate agent <ExternalLink size={11}/></a>}</div><div><small>CUSTOMER LIVE GPS</small><b>{loc.customer?.sharing?pointText(loc.customer.lat,loc.customer.lng):'Not sharing live location'}</b>{loc.customer?.sharing&&<a href={mapUrl(loc.customer.lat,loc.customer.lng)} target="_blank" rel="noreferrer">Locate customer <ExternalLink size={11}/></a>}</div></div><iframe className="live-map-frame" title={`Live map for delivery ${shortId(o.id)}`} loading="lazy" src={`https://maps.google.com/maps?q=${loc.agent?.lat??o.pickup_lat},${loc.agent?.lng??o.pickup_lng}&z=15&output=embed`}/><a className="btn-outline btn-wide" href={directionsUrl(o)} target="_blank" rel="noreferrer"><Route size={15}/> Open planned route in Maps</a><p className="tracking-footnote">Last agent update: {loc.agent?formatDate(loc.agent.updated_at):'Not received yet'}</p></article>})}</div>:<EmptyState icon={Navigation} title="No active deliveries" text="Agent locations will appear here after paid orders are assigned and agents start their jobs."/>}</>}
function SettingsPanel({settings,setSettings,onSave,busy}:any){const change=(key:string,value:any)=>setSettings((v:any)=>({...v,[key]:value}));return <section className="panel-card settings-panel"><div className="panel-heading"><div><span className="eyebrow-small">CHECKOUT CONFIGURATION</span><h2>Pricing & payment account</h2><p>Customers see these details after the route quote is calculated.</p></div><span className="panel-icon"><Settings/></span></div><form onSubmit={onSave}><div className="form-grid"><label>Base delivery fee (ETB)<input type="number" min="0" step="0.01" value={settings.base_fee_etb??''} onChange={e=>change('base_fee_etb',e.target.value===''?null:Number(e.target.value))} required/></label><label>Price per kilometre (ETB)<input type="number" min="0" step="0.01" value={settings.rate_per_km_etb??''} onChange={e=>change('rate_per_km_etb',e.target.value===''?null:Number(e.target.value))} required/></label><label>Bank name<input value={settings.bank_name||''} onChange={e=>change('bank_name',e.target.value)} required placeholder="Bank of..."/></label><label>Account holder name<input value={settings.account_name||''} onChange={e=>change('account_name',e.target.value)} required/></label><label className="full-field">Account number<input value={settings.account_number||''} onChange={e=>change('account_number',e.target.value)} required/></label></div><div className="notice-line"><AlertTriangle size={15}/> Save verified bank details here before asking customers to transfer money. Customers cannot submit payment receipts until a valid account number is saved.</div><button className="btn-primary" disabled={busy==='settings'}><Check size={15}/> Save checkout settings</button></form></section>}
function LiveDriverMap({agent,pickup,destination,headingToPickup,recenter}:{agent:any,pickup:any,destination:any,headingToPickup:boolean,recenter:number}){
  const host=useRef<HTMLDivElement|null>(null)
  const mapRef=useRef<any>(null)
  const agentMarker=useRef<any>(null)
  const pickupMarker=useRef<any>(null)
  const destinationMarker=useRef<any>(null)
  const routeLine=useRef<any>(null)
  const [mapError,setMapError]=useState('')
  const [mapReady,setMapReady]=useState(false)
  const target=headingToPickup?pickup:destination
  const valid=(p:any)=>!!p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)
  useEffect(()=>{
    let cancelled=false
    const loadCss=(href:string)=>{if(document.querySelector('link[data-yoya-leaflet="'+href+'"]'))return;const l=document.createElement('link');l.rel='stylesheet';l.href=href;l.dataset.yoyaLeaflet=href;document.head.appendChild(l)}
    const loadScript=(src:string)=>new Promise<void>((resolve,reject)=>{const old=document.querySelector('script[data-yoya-leaflet="'+src+'"]') as HTMLScriptElement|null;if(old){if((window as any).L)resolve();else old.addEventListener('load',()=>resolve(),{once:true});return}const el=document.createElement('script');el.src=src;el.async=true;el.dataset.yoyaLeaflet=src;el.onload=()=>resolve();el.onerror=()=>reject(new Error('Map library failed to load'));document.head.appendChild(el)})
    const boot=async()=>{
      try{
        loadCss('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css')
        await loadScript('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js')
        await loadScript('https://cdn.jsdelivr.net/npm/leaflet-rotate@0.2.8/dist/leaflet-rotate.js')
        if(cancelled||!host.current)return
        const L=(window as any).L
        const map=L.map(host.current,{zoomControl:false,rotate:true,bearing:0,touchRotate:true}).setView(valid(agent)?[agent.lat,agent.lng]:valid(target)?[target.lat,target.lng]:[5.636375,38.238515625],16)
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'}).addTo(map)
        L.control.zoom({position:'bottomright'}).addTo(map)
        mapRef.current=map
        setMapReady(true)
        setMapError('')
      }catch(e){if(!cancelled)setMapError('Map could not load. Check your internet connection and reload this page.')}
    }
    void boot()
    return()=>{cancelled=true;if(mapRef.current){mapRef.current.remove();mapRef.current=null}}
  },[])
  useEffect(()=>{
    const map=mapRef.current
    const L=(window as any).L
    if(!map||!L)return
    const pin=(color:string,letter:string)=>L.divIcon({className:'yoya-map-pin-wrap',html:'<div style="width:30px;height:38px;position:relative"><div style="position:absolute;left:3px;top:1px;width:24px;height:24px;border:3px solid white;border-radius:50% 50% 50% 0;transform:rotate(-45deg);background:'+color+';box-shadow:0 2px 8px #0005"></div><b style="position:absolute;left:9px;top:4px;color:white;font:700 12px Arial">'+letter+'</b></div>',iconSize:[30,38],iconAnchor:[15,36]})
    const agentIcon=L.divIcon({className:'yoya-agent-marker',html:'<div style="width:36px;height:36px;border:3px solid white;border-radius:50%;background:#1769e0;box-shadow:0 2px 12px #0007;display:grid;place-items:center;color:white;font-size:20px">▲</div>',iconSize:[36,36],iconAnchor:[18,18]})
    if(valid(pickup)){if(pickupMarker.current)pickupMarker.current.setLatLng([pickup.lat,pickup.lng]);else pickupMarker.current=L.marker([pickup.lat,pickup.lng],{icon:pin('#d97706','P')}).addTo(map).bindPopup('Pickup point')}else if(pickupMarker.current){map.removeLayer(pickupMarker.current);pickupMarker.current=null}
    if(valid(destination)){if(destinationMarker.current)destinationMarker.current.setLatLng([destination.lat,destination.lng]);else destinationMarker.current=L.marker([destination.lat,destination.lng],{icon:pin('#16a34a','D')}).addTo(map).bindPopup('Customer destination')}else if(destinationMarker.current){map.removeLayer(destinationMarker.current);destinationMarker.current=null}
    if(valid(agent)){if(agentMarker.current)agentMarker.current.setLatLng([agent.lat,agent.lng]);else agentMarker.current=L.marker([agent.lat,agent.lng],{icon:agentIcon,zIndexOffset:1000}).addTo(map).bindPopup('Your live location')}
    if(valid(agent)&&valid(target)){
      const key=agent.lat.toFixed(4)+','+agent.lng.toFixed(4)+'>'+target.lat+','+target.lng
      if((routeLine.current as any)?.__key!==key){
        const line=routeLine.current
        fetch('https://router.project-osrm.org/route/v1/driving/'+agent.lng+','+agent.lat+';'+target.lng+','+target.lat+'?overview=full&geometries=geojson').then(r=>r.json()).then(data=>{
          if(!mapRef.current||!data.routes?.[0])return
          const coords=data.routes[0].geometry.coordinates.map((p:number[])=>[p[1],p[0]])
          if(line)mapRef.current.removeLayer(line)
          const next=L.polyline(coords,{color:'#1769e0',weight:6,opacity:.9}).addTo(mapRef.current)
          ;(next as any).__key=key;routeLine.current=next
        }).catch(()=>{})
      }
    }else if(routeLine.current){map.removeLayer(routeLine.current);routeLine.current=null}
    if(valid(agent))map.panTo([agent.lat,agent.lng],{animate:true,duration:.5})
  },[agent?.lat,agent?.lng,pickup?.lat,pickup?.lng,destination?.lat,destination?.lng,headingToPickup,mapReady])
  useEffect(()=>{const map=mapRef.current;if(!map)return;const onOrientation=(event:any)=>{const raw=Number.isFinite(event.webkitCompassHeading)?event.webkitCompassHeading:Number.isFinite(event.alpha)?360-event.alpha:null;if(raw!=null&&typeof map.setBearing==='function')map.setBearing(-raw)};window.addEventListener('deviceorientationabsolute',onOrientation as EventListener);window.addEventListener('deviceorientation',onOrientation as EventListener);return()=>{window.removeEventListener('deviceorientationabsolute',onOrientation as EventListener);window.removeEventListener('deviceorientation',onOrientation as EventListener)}},[mapReady])
  useEffect(()=>{const map=mapRef.current;if(!map)return;const point=valid(agent)?[agent.lat,agent.lng]:valid(target)?[target.lat,target.lng]:null;if(point)map.setView(point,17,{animate:true})},[recenter,mapReady])
  return <div className="driver-live-map-inner"><div ref={host} className="driver-leaflet-host"/>{mapError&&<div className="driver-map-load-error">{mapError}</div>}<div className="driver-map-legend"><span><i className="pickup"/> Pickup</span><span><i className="destination"/> Destination</span><span><i className="agent"/> You</span></div></div>
}
function AgentDriverScreen({orders,locations,onStatus,busy,profileName,onSignOut}:any){
  const [expanded,setExpanded]=useState(false)
  const [dark,setDark]=useState(false)
  const [selected,setSelected]=useState('')
  const [recenter,setRecenter]=useState(0)
  const active=orders.filter((o:Order)=>['assigned','agent_en_route_pickup','picked_up','in_transit'].includes(o.status))
  const order=active.find((o:Order)=>o.id===selected)||active[0]
  useEffect(()=>{if(order&&!active.some((o:Order)=>o.id===selected))setSelected(order.id)},[order?.id,selected])
  const agent=order?locations?.[order.id]?.agent:null
  const destination=order&&order.destination_lat!=null&&order.destination_lng!=null?{lat:Number(order.destination_lat),lng:Number(order.destination_lng)}:null
  const pickup=order&&order.pickup_lat!=null&&order.pickup_lng!=null?{lat:Number(order.pickup_lat),lng:Number(order.pickup_lng)}:null
  const hasDestination=!!destination&&Number.isFinite(destination.lat)&&Number.isFinite(destination.lng)
  const hasPickup=!!pickup&&Number.isFinite(pickup.lat)&&Number.isFinite(pickup.lng)
  const hasAgent=!!agent&&Number.isFinite(agent.lat)&&Number.isFinite(agent.lng)
  const headingToPickup=!!order&&['assigned','agent_en_route_pickup'].includes(order.status)
  const routeTarget=headingToPickup?pickup:destination
  const hasRouteTarget=headingToPickup?hasPickup:hasDestination
  const accuracy=Number(agent?.accuracy_m||0)
  const stale=agent?.updated_at?Date.now()-new Date(agent.updated_at).getTime()>45000:false
  const weak=hasAgent&&(accuracy>100||stale)
  const distanceLeft=hasAgent&&hasDestination?haversineMetres(agent.lat,agent.lng,destination.lat,destination.lng):null
  const eta=order?Math.max(1,Math.round((Number(order.route_duration_s||0)/60)*(distanceLeft!=null&&Number(order.route_distance_m)>0?Math.min(1,distanceLeft/Number(order.route_distance_m)):1))):null
  const next=order?.status==='assigned'?'agent_en_route_pickup':order?.status==='agent_en_route_pickup'?'picked_up':order?.status==='picked_up'?'in_transit':order?.status==='in_transit'?'delivered':null
  const nextLabel=order?.status==='assigned'?'Start pickup':order?.status==='agent_en_route_pickup'?'Picked up':order?.status==='picked_up'?'Start delivery':order?.status==='in_transit'?'Delivered':'Job complete'
  const callNumber=order?.recipient_phone
  const action=()=>{if(order&&next)onStatus(order,next)}
  return <main className={dark?'yoya-driver-screen is-dark':'yoya-driver-screen'}>
    <header className="driver-topbar">
      <div className="driver-brand" title={profileName}><span className="driver-brand-icon"><Truck size={19}/></span><span>YOYA <small>DELIVERY</small></span></div>
      <div className="driver-top-actions"><span className="driver-online"><i/> Online</span><button className="driver-icon-btn" onClick={()=>setDark(v=>!v)} aria-label="Toggle map theme" title="Toggle map theme">{dark?<span>☀</span>:<span>☾</span>}</button><button className="driver-icon-btn" onClick={onSignOut} aria-label="Sign out" title="Sign out"><LogOut size={17}/></button></div>
    </header>
    <section className="driver-map-stage" aria-label="Live delivery map">
      <div className="driver-map-canvas driver-live-map">
        {order?<LiveDriverMap agent={agent} pickup={hasPickup?pickup:null} destination={hasDestination?destination:null} headingToPickup={headingToPickup} recenter={recenter}/>:<div className="driver-map-empty"><MapPin size={32}/><b>Waiting for a delivery</b><span>Your next assigned job will appear here.</span></div>}
        <div className="driver-map-route-label"><span className="driver-map-caption"><span/> {headingToPickup?'ROUTE TO PICKUP':'ROUTE TO CUSTOMER'}</span>{hasAgent&&<small>Live GPS · {agent.lat.toFixed(5)}, {agent.lng.toFixed(5)}</small>}</div>
      </div>
      <div className="driver-map-tools"><span className="driver-map-caption"><span/> LIVE MAP</span><button className="driver-recenter" onClick={()=>setRecenter(v=>v+1)}><Navigation size={15}/> Re-center</button></div>
      <div className="driver-map-attribution">© OpenStreetMap contributors · Compass rotation when supported</div>
      {(!hasAgent||weak)&&<div className={weak?'driver-gps-alert is-weak':'driver-gps-alert'}><span className="driver-gps-symbol">⌖</span><span><b>{!hasAgent?'GPS signal unavailable':stale?'GPS signal is delayed':'GPS signal is weak'}</b><small>{!hasAgent?'Turn on location and allow YOYA to access your position.':stale?'Waiting for a fresh location update. Keep this screen open.':'Accuracy ±'+Math.round(accuracy)+' m. Move to an open area for a stronger signal.'}</small></span></div>}
      {headingToPickup&&!hasPickup&&<div className="driver-gps-alert is-weak"><span className="driver-gps-symbol">!</span><span><b>Pickup pin missing</b><small>Operations must add the exact pickup GPS before a pickup route can be shown.</small></span></div>}
    </section>
    <section className={expanded?'driver-sheet is-expanded':'driver-sheet'}>
      <button className="driver-sheet-handle" onClick={()=>setExpanded(v=>!v)} aria-label={expanded?'Collapse job details':'Expand job details'}><span/></button>
      {order?<>
        <div className="driver-job-heading"><div><span className="driver-eyebrow">{order.status==='in_transit'?'DELIVER TO CUSTOMER':order.status==='picked_up'?'PACKAGE COLLECTED':'ACTIVE DELIVERY'}</span><h1>{order.recipient_name||'Customer'}</h1><p>{order.item_description}</p></div><span className="driver-job-id">#{String(order.id).slice(0,8).toUpperCase()}</span></div>
        <div className="driver-trip-stats"><div><strong>{distanceLeft==null?'—':distanceLeft>=1000?(distanceLeft/1000).toFixed(1)+' km':Math.round(distanceLeft)+' m'}</strong><small>Distance remaining*</small></div><div><strong>{eta==null?'—':eta+' min'}</strong><small>Estimated time</small></div><div><strong>{order.status==='in_transit'?'En route':'Active'}</strong><small>Job status</small></div></div>
        <div className="driver-address-row"><span className="driver-address-icon"><MapPin size={18}/></span><span><small>SHARED CUSTOMER GPS PIN</small><b>{hasDestination?destination.lat.toFixed(5)+', '+destination.lng.toFixed(5):'Customer pin unavailable'}</b><em>{order.recipient_note||'Use the shared pin and call the customer if you need help finding the exact meeting point.'}</em></span></div>
        {expanded&&<div className="driver-expanded-details"><div><small>ITEM</small><b>{order.item_description}</b></div><div><small>RECIPIENT PHONE</small><b>{callNumber||'Not provided'}</b></div><div><small>PICKUP POINT</small><b>{hasPickup?pickup.lat.toFixed(5)+', '+pickup.lng.toFixed(5):'Not provided'}</b></div>{order.pickup_note&&<p>{order.pickup_note}</p>}<small>*Remaining distance is a straight-line GPS estimate, not a road-route recalculation.</small></div>}
        <div className="driver-action-row">{callNumber?<button type="button" className="driver-call-btn" onClick={async()=>{try{await navigator.clipboard.writeText(String(callNumber))}catch{}window.location.href='tel:'+String(callNumber).replace(/[^+0-9]/g,'')}}><Phone size={19}/> Copy number & call</button>:<button className="driver-call-btn is-disabled" disabled><Phone size={19}/> No phone number</button>}<button className="driver-main-action" disabled={!next||busy==='status-'+order.id} onClick={action}>{busy==='status-'+order.id?'Updating…':next==='delivered'?'Mark delivered':nextLabel}<ArrowRight size={19}/></button></div>
      </>:<div className="driver-no-job"><span><Bike size={28}/></span><h2>No assigned deliveries</h2><p>Your next job will appear here when YOYA operations assigns it to your account.</p><button onClick={onSignOut}>Sign out</button></div>}
    </section>
  </main>
}
function mercatorWorld(lat:number,lng:number,zoom:number){const size=256*2**zoom;const safeLat=Math.max(-85.05112878,Math.min(85.05112878,lat));const sin=Math.sin(safeLat*Math.PI/180);return{x:(lng+180)/360*size,y:(.5-Math.log((1+sin)/(1-sin))/(4*Math.PI))*size}}
function haversineMetres(a:number,b:number,c:number,d:number){const rad=(v:number)=>v*Math.PI/180;const x=rad(c-a),y=rad(d-b);const h=Math.sin(x/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(y/2)**2;return 6371000*2*Math.atan2(Math.sqrt(h),Math.sqrt(1-h))}

export default App
