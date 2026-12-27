// مدير غرفة الصوت — Cloudflare Realtime SFU + تنسيق عبر RTDB
import {
  ref, onValue, update, onDisconnect, runTransaction, type DatabaseReference,
} from "firebase/database";
import { rtdb } from "@/lib/firebase/config";
import {
  newSession, pushTracks, renegotiate, getIceServers, RealtimeError, firstTrackError, updateTracks,
} from "@/lib/realtime/client";


export interface VoiceParticipant {
  uid: string;
  name: string;
  /** يُنشران فقط حين يبدأ فعلاً بالبثّ — المستمع بلا مسار */
  sessionId?: string;
  trackName?: string;
  /** الإذن — يملكه صاحب الغرفة وحده */
  allowed?: boolean;
  /** المفتاح — يملكه صاحب الجهاز: هل يبثّ الآن فعلاً */
  micOn?: boolean;
  kicked?: boolean;
  /** معرّف هذا الاتصال تحديداً — يمنع نسخةً قديمة من مسح حضور نسخة أحدث */
  cid?: string;
  /** مشاركة الشاشة: المسار وجلسته — يُكتبان بعد اكتمال الاتصال فقط */
  screenTrack?: string;
  screenSession?: string;
  /** أوقف المشارِك شاشته مؤقّتاً (المسار باقٍ، والاستئناف بلا نافذة اختيار) */
  screenPaused?: boolean;
  /** مكان الشاشة: "main" سطح المسرح · "side" (أو true من نسخة سابقة) بجانب الأداة */
  screenDock?: "main" | "side" | boolean;
}

/** نتيجة محاولة مشاركة الشاشة */
export type ScreenResult = "ok" | "forbidden" | "unsupported" | "cancelled" | "budget" | "network";

/* ════════════════════════════════════════════════════════════
   مشاركة الشاشة — نفس طريق الصوت تماماً

   شبكات الجوّال (موبيليس، أوريدو، جيزي) وأغلب ADSL والألياف خلف CGNAT،
   فالاتصال المباشر بين جهازين يفشل عند نسبة منهم. لذلك لا P2P: الشاشة
   مسارٌ إضافيّ على اتصال الصوت نفسه بخادم Cloudflare (وTURN على 443 حين
   تحجب الشبكة UDP). كلّ مشاهد يسحب نسخة واحدة مهما كبر الصفّ.

   «وضع المستندات»: 5 صور/ثانية، `contentHint = "text"` فيحفظ المُرمِّز
   حدّة الحروف بدل سلاسة الحركة، وسقف معدّل منخفض. الشرائح والتمارين
   ثابتة في أغلب الوقت، فالاستهلاك أقلّ 3–4 مرّات والنصّ أوضح.

   طبقتان (simulcast): «f» كاملة و«h» بنصف الدقّة. من ضعفت شبكته ينزل
   إلى «h» وحده (`setScreenLayer`)، والصوت أولوية دائماً (`priority`).
   ════════════════════════════════════════════════════════════ */
export const SCREEN_LAYERS: RTCRtpEncodingParameters[] = [
  { rid: "f", maxBitrate: 450_000, maxFramerate: 5, priority: "low", networkPriority: "low" },
  { rid: "h", maxBitrate: 150_000, maxFramerate: 5, scaleResolutionDownBy: 2, priority: "low", networkPriority: "low" },
];
const SCREEN_SUFFIX = "#screen";
const isScreenId = (id: string) => id.endsWith(SCREEN_SUFFIX);
const baseUid = (id: string) => (isScreenId(id) ? id.slice(0, -SCREEN_SUFFIX.length) : id);

/** نتيجة محاولة فتح الميكروفون — كل حالة لها رسالة مختلفة في الواجهة */
export type MicResult =
  | "ok"
  | "forbidden"    // لا إذن من صاحب الغرفة
  | "denied"       // المتصفّح رفض الإذن
  | "unsupported"  // متصفّح داخلي (فيسبوك/إنستغرام) أو صفحة غير آمنة
  | "no-device"    // لا ميكروفون في الجهاز
  | "busy"         // تطبيق آخر يستعمل الميكروفون
  | "reconnect"    // المسار القديم انتهى ولم يُقبل الجديد: يُعاد الاتصال كلّه
  | "blocked"      // الخادم قبل الصوت لكنّ الشبكة لم تسمح باكتمال الاتصال (UDP محجوب)
  | "network";     // خادم الصوت رفض النشر أو تعذّر الوصول إليه

/* ════════════════════════════════════════════════════════════
   v7 — لماذا كان الميكروفون «لا يعمل»

   الصوت كان ينهار بصمت في خمسة مواضع متسلسلة، يكفي أيٌّ منها:

   ١) **الإعلان قبل الجاهزية.** يكتب المتحدّث `trackName` في القاعدة
      فور ردّ Cloudflare، قبل أن يكتمل اتصاله بالخادم. فيطلب
      المستمعون مساراً لم يصل بعد ⇒ يفشل الطلب.

   ٢) **لا إعادة محاولة.** كان المستمع يُعلِّم المتحدّث «مشتركاً» *قبل*
      الطلب. ففشلٌ واحد (وهو مضمون بسبب ١) = صمتٌ دائم حتى إعادة
      تحميل الصفحة.

   ٣) **أخطاء مبتلعة.** فشل النشر يُكتب في `console` ثمّ يُكمل الكود:
      الزرّ أخضر و«الميكروفون مفتوح» ولا أحد يسمع. ثمّ إنّ Cloudflare
      يُرجع أخطاء المسارات **بحالة 200** داخل الجسم، ولم تكن تُفحص.

   ٤) **انقطاع الشبكة يمحو الحضور.** `onDisconnect().remove()` يعمل عند
      أوّل تذبذب في شبكة الهاتف، ولا شيء يُعيد كتابة الحضور بعد عودة
      الاتصال ⇒ المتحدّث يختفي من القاعدة فلا يسمعه من يدخل بعده.

   ٥) **عقدة تفاوض عالقة.** إن فشل تفاوضٌ في منتصفه بقي الاتصال في
      حالة `have-remote-offer`، فتفشل كل محاولة بعده إلى الأبد.

   ٦) **v8 — جلسة عالقة بعد سحبٍ فاشل.** Cloudflare يرسل عرض SDP حتى حين
      يفشل السحب، وكنّا نرمي الخطأ قبل الإجابة عنه ⇒ الجلسة تنتظر جواباً
      إلى الأبد، ويفشل كلّ ما بعدها ومنه نشر الميكروفون. ومعه: لا يُرسل
      `mid` فارغاً أبداً (كان يُرفض بـ`decoding_error`).

   ٧) **v10 — الصوت «يروح بين الحين والآخر».** في حصّة حيّة خرجت صفحة
      الأستاذ إلى الخلفية (الشاشة تنطفئ وهو يشرح بلا لمس، أو تطبيق آخر)
      فتوقّف صوته. الشاشة تبقى الآن مضاءة (`room-voice-bar`)، وما يلي
      يعيد الصوت وحده بعد أيّ توقّف:
      أ) عند تبدّل شبكة الهاتف يعود العميل ويكتب حضوره، ثمّ يكتشف الخادم
         **متأخّراً** موت الاتصال القديم فينفّذ `onDisconnect` القديمة ويمحو
         الحضور الجديد. الأستاذ يتكلّم وعقدته غائبة ⇒ لا أحد يسمعه، ولا
         تنبيه عنده. الآن من يرى عقدته غائبة يعيد كتابتها (`heal`)، ومن
         يستمع ينتظر لحظات قبل أن يقطع.
      ب) مسار بلا حزم 30 ثانية قد يحذفه Cloudflare (في وثائقه؛ وفي قياسنا
         عاش 40 ثانية). بعد صمت طويل ننشر مساراً جديداً احتياطاً.
      ج) مكالمة أو تطبيق آخر يُنهي مسار الميكروفون والزرّ يبقى «مفتوحاً».
         الآن حارس (`watch`) يعدّ الحزم في الاتجاهين ويصلح ما توقّف.

   وكلّها مُعالَجة أدناه بالترتيب نفسه.
   ════════════════════════════════════════════════════════════ */

const FALLBACK_ICE: RTCIceServer[] = [{ urls: "stun:stun.cloudflare.com:3478" }];
const RETRY_DELAYS = [800, 1600, 3200, 6000, 10000, 15000];
const CONNECT_TIMEOUT = 15000;
/* وثائق Cloudflare: المسار الذي لا تصله حزم 30 ث قد يُحذف. بعدها ننشر جديداً */
const TRACK_TTL = 30000;
const WATCH_EVERY = 4000;
/** بلا حزم كلّ هذا الوقت = المسار توقّف */
const STALL = 8000;
/** غياب عقدة المتكلّم لحظةً (عودة شبكة) لا يقطع صوته */
const GONE_GRACE = 6000;

function newCid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

/* رقم المسار (mid) من نصّ SDP نفسه: نبحث عن القسم الذي يحمل معرّف مسارنا في
   سطر `a=msid:` ونقرأ `a=mid:` منه. احتياطٌ إن لم يُسنده المتصفّح إلى الكائن. */
function midFromSdp(sdp: string | undefined, trackId: string): string | null {
  if (!sdp || !trackId) return null;
  for (const section of sdp.split(/\r?\n(?=m=)/)) {
    if (!section.startsWith("m=")) continue;
    if (!new RegExp(`^a=msid:\\S+ ${trackId.replace(/[{}]/g, "\\$&")}\\s*$`, "m").test(section)) continue;
    const m = /^a=mid:(\S+)/m.exec(section);
    if (m) return m[1];
  }
  return null;
}

export class VoiceManager {
  private pc: RTCPeerConnection | null = null;
  private localStream: MediaStream | null = null;
  private sender: RTCRtpSender | null = null;
  private sessionId = "";
  private trackName = "";
  private published = false;
  private destroyed = false;
  private readonly cid = newCid();
  /** السبب التقنيّ لآخر فشل — يُعرض للأدمن وفي صفحة الفحص */
  private lastError = "";
  /** أنواع مرشّحي ICE التي جمعها المتصفّح: host / srflx / relay */
  private candidateTypes = new Set<string>();

  /** uid → «sessionId/trackName» — يُكتب **بعد** نجاح الاشتراك فقط */
  private subscribed = new Map<string, string>();
  private pending = new Set<string>();
  private retries = new Map<string, number>();
  private retryTimers = new Map<string, ReturnType<typeof setTimeout>>();

  private midToUid = new Map<string, string>();
  /** id → mid لمسارات الشاشة المسحوبة — لتبديل الطبقة */
  private screenMid = new Map<string, string>();
  private screenStream: MediaStream | null = null;
  private screenTr: RTCRtpTransceiver | null = null;
  private screenName = "";
  private sharing = false;
  private screenPaused = false;
  /** مسارات وصلت قبل أن نعرف صاحبها — تُسلَّم حين يُعرف */
  private orphanTracks = new Map<string, MediaStreamTrack>();
  private remoteStreams = new Map<string, MediaStream>();

  /* كل تفاوض يمرّ من هنا. التفاوضان المتزامنان (نشر الميكروفون بينما
     يشترك في وافد جديد) يُنتجان حالة «glare» تُسقط الاتصال كلّه. */
  private chain: Promise<void> = Promise.resolve();
  private unsubVoice?: () => void;
  private unsubConn?: () => void;
  private disconnectTimer?: ReturnType<typeof setTimeout>;
  private lastSnapshot: Record<string, VoiceParticipant> = {};

  private sessionAt = 0;
  private watchTimer?: ReturnType<typeof setInterval>;
  private healedAt = 0;
  private healTimer?: ReturnType<typeof setTimeout>;
  private recovering = false;
  /** آخر لحظة أرسلنا فيها صوتاً (أو شاشة) فعلاً — انظر TRACK_TTL */
  private sent = { n: -1, at: 0 };
  private screenOffAt = 0;
  private uidMid = new Map<string, string>();
  private heard = new Map<string, { n: number; at: number; wait: number }>();
  private goneAt = new Map<string, number>();
  private wantKey = new Map<string, string>();

  private allowed = false;   // إذن المالك
  private micOn = false;     // مفتاح صاحب الجهاز
  private voiceOpen = false; // «اسمح للجميع بالكلام»
  private _ownerUid = "";

  onRemoteStream?: (uid: string, stream: MediaStream) => void;
  /** شاشة مشارِك وصلت (stream) أو انتهت (null) */
  onRemoteScreen?: (uid: string, stream: MediaStream | null) => void;
  /** مشاركتي أنا بدأت أو توقّفت (ومنه زرّ «أوقف المشاركة» في المتصفّح) */
  onScreenChange?: (stream: MediaStream | null) => void;
  onScreenPaused?: (paused: boolean) => void;
  onRemoteGone?: (uid: string) => void;
  onParticipants?: (list: VoiceParticipant[]) => void;
  onPermissionChange?: (allowed: boolean) => void;
  onMicChange?: (on: boolean) => void;
  onLeave?: () => void;
  onConnectionLost?: (state: string) => void;
  onConnected?: () => void;
  /** الميكروفون استُعيد بمسار جديد — مؤشّر المستوى يحتاج المجرى الجديد */
  onMicStream?: () => void;
  /** الميكروفون توقّف ولم يُستعد بعد (null = عاد) */
  onMicTrouble?: (why: MicResult | null) => void;

  constructor(
    private roomId: string,
    private uid: string,
    private name: string,
    private isOwner: boolean,
  ) {}

  private voicePath() { return `roomLive/${this.roomId}/voice`; }
  private myRef(): DatabaseReference { return ref(rtdb, `${this.voicePath()}/${this.uid}`); }

  /** هل يجوز لهذا الشخص أن يتكلّم الآن؟ */
  canSpeak() { return this.isOwner || this.allowed || this.voiceOpen; }
  /** الشاشة للأستاذ ولمن أذن له صراحةً — «الكلام الحرّ» لا يفتحها للجميع */
  canShare() { return this.isOwner || this.allowed; }
  isSharing() { return this.sharing; }
  isScreenPaused() { return this.screenPaused; }
  isMicOn() { return this.micOn; }
  getLastError() { return this.lastError; }
  getLocalStream() { return this.localStream; }

  /** صاحب الغرفة يُسمع دائماً. تغييره يُعيد فحص الاشتراكات فوراً —
      كان يُضبط فقط ولا يُعاد الفحص حتى أوّل تغيير في القاعدة. */
  set ownerUid(v: string) {
    if (v === this._ownerUid) return;
    this._ownerUid = v;
    this.reconcile();
  }
  get ownerUid() { return this._ownerUid; }

  /* ════════════════════════════════════════════════════════
     الدخول — استماعٌ فقط، بلا `getUserMedia` ولا إذن متصفّح
     ════════════════════════════════════════════════════════ */
  async join() {
    await this.openSession();
    if (this.destroyed) return;

    const iceServers = await getIceServers().catch(() => FALLBACK_ICE);
    if (this.destroyed) return;

    this.pc = new RTCPeerConnection({ iceServers, bundlePolicy: "max-bundle" });
    this.pc.onicecandidate = (e) => {
      const c = e.candidate;
      if (!c) return;
      const t = (c as RTCIceCandidate & { type?: string }).type || / typ (\w+)/.exec(c.candidate)?.[1];
      if (t) this.candidateTypes.add(t);
    };

    this.pc.onconnectionstatechange = () => {
      const st = this.pc?.connectionState;
      if (st === "connected") {
        if (this.disconnectTimer) { clearTimeout(this.disconnectTimer); this.disconnectTimer = undefined; }
        this.onConnected?.();
      } else if (st === "failed") {
        this.onConnectionLost?.(st);
      } else if (st === "disconnected") {
        /* «disconnected» عابرٌ غالباً على شبكة الهاتف ويعود من نفسه.
           نُبلغ فقط إن دام: إعلان الانقطاع عند كل تذبذب يُزعج بلا فائدة. */
        if (this.disconnectTimer) clearTimeout(this.disconnectTimer);
        this.disconnectTimer = setTimeout(() => {
          if (this.pc?.connectionState === "disconnected") this.onConnectionLost?.("disconnected");
        }, 6000);
      }
    };

    this.pc.ontrack = (e) => {
      const mid = e.transceiver?.mid ?? "";
      const uid = this.midToUid.get(mid);
      if (!uid) { if (mid) this.orphanTracks.set(mid, e.track); return; }
      this.deliverTrack(uid, e.track);
    };

    await this.writePresence();
    if (this.destroyed) return;

    /* ── (٤) عودة الاتصال تُعيد الحضور ──
       `.info/connected` يتحوّل إلى true عند كل اتصال (الأوّل وكل عودة).
       نُعيد عندها تسجيل `onDisconnect` وكتابة الحضور كاملاً — بما فيه
       مسار البثّ إن كان الميكروفون مفتوحاً — فلا يختفي المتحدّث بعد
       تذبذب الشبكة. */
    let first = true;
    this.unsubConn = onValue(ref(rtdb, ".info/connected"), (snap) => {
      if (snap.val() !== true) return;
      if (first) { first = false; return; }      // الأوّل كُتب للتوّ أعلاه
      void this.writePresence().catch(() => {});
    });

    this.unsubVoice = onValue(ref(rtdb, this.voicePath()), (snap) => {
      const val = (snap.val() as Record<string, VoiceParticipant>) ?? {};
      this.lastSnapshot = val;
      const list = Object.entries(val).map(([id, v]) => ({ ...v, uid: id }));
      this.onParticipants?.(list);

      const me = val[this.uid];
      if (me?.kicked) { void this.leave(); return; }
      if (!me?.cid) this.heal();

      /* سحب الإذن يُغلق الميكروفون فوراً — ولا ينتظر موافقة صاحبه. */
      const nowAllowed = this.isOwner || !!me?.allowed;
      if (nowAllowed !== this.allowed) {
        const before = this.canSpeak();
        this.allowed = nowAllowed;
        if (before !== this.canSpeak()) this.onPermissionChange?.(this.canSpeak());
        if (!this.canSpeak() && this.micOn) void this.disableMic();
        if (!this.canShare() && this.sharing) void this.stopScreen();
      }

      this.reconcile();
    });

    this.watchTimer = setInterval(() => void this.watch(), WATCH_EVERY);
    if (typeof document !== "undefined") document.addEventListener("visibilitychange", this.onVisible);
  }

  private onVisible = () => { if (document.visibilityState === "visible") void this.watch(); };

  /** عقدتي غابت وأنا متّصل: أعيدها كاملة بمسارها (انظر ٧‑أ أعلاه) */
  private heal() {
    if (this.destroyed || this.healTimer) return;
    this.healTimer = setTimeout(() => {
      this.healTimer = undefined;
      if (this.destroyed || this.lastSnapshot[this.uid]?.cid) return;
      this.healedAt = Date.now();
      void this.writePresence().catch(() => {});
    }, Math.max(250, 3000 - (Date.now() - this.healedAt)));
  }

  /* ════════════════════════════════════════════════════════
     الحارس: هل يصل الصوت فعلاً؟ يعدّ الحزم المرسلة والمستقبلة
     ════════════════════════════════════════════════════════ */
  private async watch() {
    const pc = this.pc;
    if (!pc || this.destroyed) return;
    if (pc.connectionState === "failed") { this.onConnectionLost?.("failed"); return; }
    const out = new Map<string, number>(), inn = new Map<string, number>();
    try {
      (await pc.getStats()).forEach((r) => {
        if (r.type === "outbound-rtp" && r.mid != null) out.set(r.mid, r.packetsSent ?? 0);
        if (r.type === "inbound-rtp" && r.mid != null) inn.set(r.mid, r.packetsReceived ?? 0);
      });
    } catch { return; }
    if (this.destroyed || pc !== this.pc) return;
    const now = Date.now();

    /* ما أرسله أنا */
    if (this.micOn && this.sender) {
      const mid = pc.getTransceivers().find((t) => t.sender === this.sender)?.mid ?? "";
      const n = out.get(mid) ?? 0;
      if (n !== this.sent.n) this.sent = { n, at: now };
      const track = this.localStream?.getAudioTracks()[0];
      const dead = !track || track.readyState === "ended";
      if (pc.connectionState === "connected" && (dead || now - this.sent.at > STALL)) void this.recoverMic();
    }

    /* ما أسمعه */
    if (pc.connectionState === "connected") {
      for (const uid of Array.from(this.subscribed.keys())) {
        if (isScreenId(uid)) continue;
        const n = inn.get(this.uidMid.get(uid) ?? "") ?? 0;
        const h = this.heard.get(uid);
        if (!h || n !== h.n || !this.lastSnapshot[uid]?.micOn) {
          this.heard.set(uid, { n, at: now, wait: h && n > 0 && n !== h.n ? STALL : h?.wait ?? STALL });
          continue;
        }
        if (now - h.at < h.wait || this.pending.has(uid)) continue;
        /* ميكروفونه مفتوح ولا يصلني شيء: أسحب المسار من جديد، بمهلة تتضاعف */
        this.heard.set(uid, { n: -1, at: now, wait: Math.min(60000, h.wait * 2) });
        this.uidMid.delete(uid);
        this.subscribed.delete(uid);
      }
    }
    this.reconcile();
  }

  /** الميكروفون «مفتوح» لكنّ صوته لا يخرج: مكالمة، أو تطبيق آخر، أو مسار انتهى */
  private async recoverMic() {
    if (this.recovering || !this.micOn || this.destroyed) return;
    /* في الخلفية يرفض المتصفّح الميكروفون: ننتظر عودة الصفحة */
    if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
    this.recovering = true;
    try {
      this.localStream?.getTracks().forEach((t) => t.stop());
      this.localStream = null;
      const res = await this.enableMic();
      if (this.destroyed) return;
      if (res === "ok") {
        if (!this.micOn) return;
        if (!this.canSpeak()) { await this.disableMic(); return; }
        this.sent = { n: -1, at: Date.now() };
        this.onMicStream?.();
        this.onMicTrouble?.(null);
      } else if (res === "reconnect") this.onConnectionLost?.("republish");
      else this.onMicTrouble?.(res);
    } finally { this.recovering = false; }
  }

  private async openSession() {
    this.sessionId = await newSession();
    this.sessionAt = Date.now();
  }

  /** جلسة لم تُفاوَض تموت عند Cloudflare بعد نحو نصف دقيقة، والطلب عليها يعلّق
      5 ثوانٍ قبل أن يُرفض. نستبدلها قبل أوّل استعمال بدل أن ننتظر الرفض. */
  private async ensureSession() {
    if (!this.pc?.remoteDescription && Date.now() - this.sessionAt > 20000) await this.openSession();
  }

  /** الحضور كاملاً. لا يكتب `allowed` لغير المالك: القاعدة تحصر تغييره
      في المالك والمشرفين، وغيابه يعني «لا إذن» كما تعنيه `false`. */
  private async writePresence() {
    const myRef = this.myRef();
    /* التسجيل قبل الإعلان: بينهما نافذة إن انقطع فيها الاتصال بقي
       المستخدم «شبحاً» في القائمة إلى الأبد. */
    /* إن انقطعت الشبكة بين الطلب وجوابه نسيته مكتبة Firebase ولم تُنهِ وعده
       أبداً، فكان الصوت يبقى على «نعيد الاتصال الآن…» إلى أن تُعاد الصفحة.
       نعيد الطلب، ثمّ نمضي: الكتابة بعده تحفظها المكتبة وتعيدها وحدها. */
    for (let i = 0; i < 3; i++) {
      const done = await Promise.race([
        onDisconnect(myRef).remove().then(() => true),
        new Promise<boolean>((r) => setTimeout(() => r(false), 4000)),
      ]);
      if (done || this.destroyed) break;
    }
    if (this.destroyed) return;
    const presence: Record<string, unknown> = { name: this.name, micOn: this.micOn, cid: this.cid };
    if (this.isOwner) presence.allowed = true;
    if (this.published && this.trackName) {
      presence.sessionId = this.sessionId;
      presence.trackName = this.trackName;
    }
    if (this.sharing && this.screenName) {
      presence.screenSession = this.sessionId;
      presence.screenTrack = this.screenName;
      if (this.screenPaused) presence.screenPaused = true;
    }
    /* `update` لا `set`: إن منحه المالك الإذن قبل أن يكتمل دخوله فإنّ
       `set` كانت ستمحو `allowed: true` التي كتبها المالك. */
    await update(myRef, presence);
  }

  /** «اسمح للجميع بالكلام» — يُمرَّر من الأعلى عند تغيّره */
  setVoiceOpen(open: boolean) {
    if (open === this.voiceOpen) return;
    const was = this.canSpeak();
    this.voiceOpen = open;
    if (was !== this.canSpeak()) this.onPermissionChange?.(this.canSpeak());
    if (!this.canSpeak() && this.micOn) void this.disableMic();
    this.reconcile();
  }

  /* ════════════════════════════════════════════════════════
     المطابقة: من يجب أن أسمعه الآن؟
     تُستدعى عند كل تغيّر في القاعدة أو في الإذن أو بعد فشلٍ مؤجَّل.
     ════════════════════════════════════════════════════════ */
  private reconcile() {
    if (!this.pc || this.destroyed) return;
    const val = this.lastSnapshot;

    for (const [uid, p] of Object.entries(val)) {
      if (uid === this.uid) continue;
      if (!p.sessionId || !p.trackName) continue;
      /* لا نشترك فيمن لا إذن له: العميل يطبّق الصلاحية عند الاستقبال
         أيضاً، فلا يكفي عميلاً معدَّلاً أن يبثّ ليُسمَع. */
      if (!(p.allowed || this.voiceOpen || uid === this._ownerUid)) continue;
      const key = `${p.sessionId}/${p.trackName}`;
      if (this.subscribed.get(uid) === key) continue;
      /* ميكروفونه مغلق: مساره قد يكون محذوفاً، ونسحبه حين يفتحه */
      if (p.micOn === false && !this.subscribed.has(uid)) continue;
      this.freshKey(uid, key);
      if (this.pending.has(uid) || this.retryTimers.has(uid)) continue;
      if (this.subscribed.has(uid)) this.dropRemote(uid);   // جلسة جديدة ⇒ مسار جديد
      this.subscribeTo(uid, { ...p, uid }, key);
    }

    /* الشاشة: الشرط نفسه لكن بلا «الكلام الحرّ» — الأستاذ أو من أذن له */
    for (const [uid, p] of Object.entries(val)) {
      if (uid === this.uid || !p.screenTrack || !p.screenSession) continue;
      if (!(p.allowed || uid === this._ownerUid)) continue;
      const id = uid + SCREEN_SUFFIX;
      const key = `${p.screenSession}/${p.screenTrack}`;
      if (this.subscribed.get(id) === key) continue;
      this.freshKey(id, key);
      if (this.pending.has(id) || this.retryTimers.has(id)) continue;
      if (this.subscribed.has(id)) this.dropRemote(id);
      this.subscribeTo(id, { ...p, uid, sessionId: p.screenSession, trackName: p.screenTrack }, key, true);
    }

    for (const id of Array.from(this.subscribed.keys())) {
      const p = val[baseUid(id)];
      const alive = isScreenId(id)
        ? !!p?.screenTrack && (!!p.allowed || baseUid(id) === this._ownerUid)
        : !!p?.sessionId;
      if (alive) { this.goneAt.delete(id); continue; }
      /* عقدته كلّها غابت؟ غالباً عودة شبكة، وصوته ما زال يصل: ننتظر قليلاً */
      const at = this.goneAt.get(id) ?? Date.now();
      if (!p && Date.now() - at < GONE_GRACE) { this.goneAt.set(id, at); continue; }
      this.dropRemote(id);
    }
  }

  /** مسار جديد لصاحبه: مهلة الإعادة القديمة لا تعنيه */
  private freshKey(id: string, key: string) {
    if (this.wantKey.get(id) === key) return;
    this.wantKey.set(id, key);
    this.retries.delete(id);
    const t = this.retryTimers.get(id);
    if (t) { clearTimeout(t); this.retryTimers.delete(id); }
  }

  private dropRemote(uid: string) {
    this.subscribed.delete(uid);
    this.retries.delete(uid);
    this.goneAt.delete(uid);
    this.heard.delete(uid);
    this.uidMid.delete(uid);
    const t = this.retryTimers.get(uid);
    if (t) { clearTimeout(t); this.retryTimers.delete(uid); }
    if (isScreenId(uid)) {
      this.screenMid.delete(uid);
      if (this.remoteStreams.delete(uid)) this.onRemoteScreen?.(baseUid(uid), null);
      return;
    }
    if (this.remoteStreams.delete(uid)) this.onRemoteGone?.(uid);
  }

  private deliverTrack(uid: string, track: MediaStreamTrack) {
    let stream = this.remoteStreams.get(uid);
    if (!stream) {
      stream = new MediaStream();
      this.remoteStreams.set(uid, stream);
    }
    if (!stream.getTracks().includes(track)) {
      if (stream.getTracks().length) {
        /* إعادة سحب: مجرى جديد، فبعض المتصفّحات لا يشغّل مساراً أُضيف لاحقاً */
        stream = new MediaStream();
        this.remoteStreams.set(uid, stream);
      }
      stream.addTrack(track);
    }
    if (isScreenId(uid)) this.onRemoteScreen?.(baseUid(uid), stream);
    else this.onRemoteStream?.(uid, stream);
  }

  /* ── (٥) أيّ تفاوض فشل في منتصفه يُعاد إلى الحالة المستقرّة ── */
  private async rollback() {
    const pc = this.pc;
    if (!pc || pc.signalingState === "stable" || pc.signalingState === "closed") return;
    try { await pc.setLocalDescription({ type: "rollback" }); } catch { /* ignore */ }
  }

  private subscribeTo(uid: string, p: VoiceParticipant, key: string, screen = false) {
    this.pending.add(uid);
    this.chain = this.chain
      .then(async () => {
        const pc = this.pc;
        if (!pc || this.destroyed) return;
        await this.ensureSession();
        const res = await pushTracks(this.sessionId, {
          tracks: [{
            location: "remote", sessionId: p.sessionId, trackName: p.trackName,
            /* الطبقة الكاملة أوّلاً؛ إن غابت (مشارِك بلا simulcast) فالمتاحة */
            ...(screen ? { simulcast: { preferredRid: "f", priorityOrdering: "asciibetical", ridNotAvailable: "asciibetical" } } : {}),
          }],
        }, { allowTrackErrors: true });
        const trackErr = firstTrackError(res);
        if (Array.isArray(res.tracks)) {
          for (const t of res.tracks) {
            if (!t.mid || t.errorCode) continue;
            this.midToUid.set(t.mid, uid);
            this.uidMid.set(uid, t.mid);
            if (screen) this.screenMid.set(uid, t.mid);
            const orphan = this.orphanTracks.get(t.mid);
            if (orphan) { this.orphanTracks.delete(t.mid); this.deliverTrack(uid, orphan); }
          }
        }
        /* ── (٦) الإجابة عن العرض **قبل** أيّ خطأ ──
           Cloudflare يرسل عرض SDP حتى حين يفشل السحب (المتحدّث لم يصل بعد).
           إن لم نُجب عنه بقيت الجلسة عالقة تنتظر جواباً، ففشل كلّ ما بعده —
           ومنه فتح الميكروفون نفسه. نُكمل التفاوض، ثمّ نرمي ليُعاد السحب. */
        if (res.requiresImmediateRenegotiation && res.sessionDescription) {
          await pc.setRemoteDescription(new RTCSessionDescription(res.sessionDescription));
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await renegotiate(this.sessionId, { type: "answer", sdp: answer.sdp });
        }
        if (trackErr) throw trackErr;
        this.subscribed.set(uid, key);
        this.retries.delete(uid);
      })
      /* ── (٢) الفشل لا يعني الاستسلام ──
         أشهر سبب: المتحدّث أعلن مساره قبل أن يصل إلى الخادم بلحظات.
         نُعيد المحاولة بمهلٍ متزايدة، فيسمعه المستمع خلال ثانية أو
         اثنتين بدل ألّا يسمعه أبداً. */
      .catch(async (e) => {
        console.warn("[BacZone voice] تعذّر الاشتراك، ستُعاد المحاولة:", e);
        await this.rollback();
        /* v9: مستمعٌ دخل غرفة صامتة ثمّ تكلّم أحدٌ بعد دقائق — جلسته انتهت
           قبل أن تُفاوَض. جلسة جديدة، والإعادة المجدولة أدناه تسحب بها. */
        if (e instanceof RealtimeError && e.code === "session_error" && !this.pc?.remoteDescription && !this.destroyed) {
          try { await this.openSession(); } catch { /* تُعاد المحاولة */ }
        }
        const n = this.retries.get(uid) ?? 0;
        if (!this.destroyed) {
          this.retries.set(uid, n + 1);
          this.retryTimers.set(uid, setTimeout(() => {
            this.retryTimers.delete(uid);
            this.reconcile();
          }, RETRY_DELAYS[Math.min(n, RETRY_DELAYS.length - 1)]));
        }
      })
      .finally(() => { this.pending.delete(uid); });
  }

  /* ════════════════════════════════════════════════════════
     فتح الميكروفون — هنا وحده يُطلب إذن المتصفّح
     ════════════════════════════════════════════════════════ */
  async enableMic(): Promise<MicResult> {
    if (!this.canSpeak()) return "forbidden";
    if (!this.pc) return "network";

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      /* متصفّح فيسبوك وإنستغرام ومسنجر الداخلي لا يدعم الميكروفون
         إطلاقاً — وهو الطريق الأشهر الذي يصل منه التلاميذ إلى الروابط. */
      return "unsupported";
    }

    try {
      if (!this.localStream || this.localStream.getAudioTracks().length === 0) {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
      }
    } catch (e) {
      const n = (e as { name?: string })?.name ?? "";
      if (n === "NotFoundError" || n === "OverconstrainedError" || n === "DevicesNotFoundError") return "no-device";
      if (n === "NotReadableError" || n === "TrackStartError" || n === "AbortError") return "busy";
      return "denied";
    }

    const track = this.localStream.getAudioTracks()[0];
    if (!track) return "no-device";
    track.enabled = true;

    this.lastError = "";
    const before = this.published;
    try {
      if (this.published && this.sender && Date.now() - this.sent.at < TRACK_TTL && !this.recovering) {
        /* المسار منشور من قبل: استبدالٌ بلا تفاوض. التفاوض في كل مرّة
           يُحدث انقطاعاً مسموعاً عند الجميع لأجل ضغطة زرّ. لكن بعد صمت
           طويل يكون الخادم قد حذفه، فننشر مساراً جديداً. */
        await this.sender.replaceTrack(track);
      } else {
        if (this.sender) await this.sender.replaceTrack(null).catch(() => {});
        await this.publish(track);           // (٣) يرمي عند الفشل — لا يبتلع
      }
    } catch (e) {
      const err = e as { message?: string; code?: string };
      this.lastError = `publish: ${err.code ? err.code + " — " : ""}${err.message ?? String(e)}`;
      console.error("[BacZone voice] فشل نشر الميكروفون:", e);
      this.localStream?.getTracks().forEach((t) => t.stop());
      this.localStream = null;
      return before ? "reconnect" : "network";
    }
    try {
      /* ── (١) لا إعلان قبل الجاهزية ── */
      await this.waitConnected();
    } catch (e) {
      /* الخادم قبل المسار، لكنّ الاتصال لم يكتمل: الشبكة تحجب UDP.
         بلا مرشّح srflx يعني أنّ STUN نفسه لم يُجب — حجبٌ كامل. */
      const types = [...this.candidateTypes].join(",") || "none";
      this.lastError = `connect: ${(e as Error).message} · ice=${this.pc?.iceConnectionState} · candidates=${types}`;
      console.error("[BacZone voice] لم يكتمل الاتصال الصوتي:", this.lastError);
      this.localStream?.getTracks().forEach((t) => t.stop());
      this.localStream = null;
      return before ? "reconnect" : "blocked";
    }

    if (this.destroyed) return "network";
    if (this.recovering && !this.micOn) {
      /* أغلقه صاحبه أثناء الاستعادة: قراره يغلب */
      track.stop();
      this.localStream = null;
      await this.sender?.replaceTrack(null).catch(() => {});
      return "ok";
    }
    this.sent = { n: -1, at: Date.now() };
    this.micOn = true;
    this.onMicChange?.(true);
    try {
      await update(this.myRef(), {
        micOn: true,
        sessionId: this.sessionId,
        trackName: this.trackName,
      });
    } catch (e) {
      console.error("[BacZone voice] تعذّر إعلان المسار:", e);
    }
    return "ok";
  }

  private publish(track: MediaStreamTrack): Promise<void> {
    const name = `mic-${this.uid}-${Date.now()}`;
    return this.publishLocal(track, name, { direction: "sendonly" })
      .then((tr) => {
        this.sender = tr.sender;
        this.trackName = name;
        this.published = true;
      });
  }

  /** ينشر مساراً محلّياً (ميكروفون أو شاشة) — كلّ التفاوض في السلسلة نفسها */
  private publishLocal(track: MediaStreamTrack, name: string, init: RTCRtpTransceiverInit): Promise<RTCRtpTransceiver> {
    const run = this.chain.then(async () => {
      const pc = this.pc;
      if (!pc) throw new Error("no peer connection");
      await this.ensureSession();
      const tr = pc.addTransceiver(track, init);
      try {
        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        /* 🐛 v8: وصل إلى Cloudflare `mid: null` فرفض الطلب كلّه
           (`decoding_error — Body JSON validation error`). لا نُرسل قيمة فارغة أبداً:
           نقرأ الرقم من SDP إن لم يُسنده المتصفّح، وإلّا نذكر السبب بوضوح. */
        const sdp = pc.localDescription?.sdp ?? offer.sdp;
        const mid = tr.mid ?? midFromSdp(sdp, track.id);
        if (!mid || !sdp) {
          const tx = pc.getTransceivers().map((t) => `${t.mid ?? "∅"}/${t.direction}`).join(",");
          throw new RealtimeError(
            `المتصفّح لم يُحدّد رقم مسار الميكروفون (signaling=${pc.signalingState} · tx=${tx})`,
            "no_mid",
          );
        }
        const body = {
          sessionDescription: { type: "offer", sdp },
          tracks: [{ location: "local", mid, trackName: name }],
        };
        let res;
        try {
          res = await pushTracks(this.sessionId, body);
        } catch (e) {
          /* 🐛 v9: جلسة Cloudflare تُنشأ عند الدخول، ومن لم يُفاوض بعد (المضيف
             وحده، أو مستمع لم يسحب أحداً) تنتهي جلسته بعد قليل بلا اتصال.
             فإن ضغط «تحدّث» بعد دقيقة — أو بقيت نافذة إذن الميكروفون مفتوحة
             على الهاتف — ردّ الخادم `session_error — Session appears to be
             disconnected`. ولأنّ الاتصال لم يُفاوَض قطّ فلا شيء يعتمد على
             الجلسة القديمة: نفتح جلسة جديدة ونعيد المحاولة مرّة واحدة. */
          const stale = e instanceof RealtimeError && e.code === "session_error" && !pc.remoteDescription;
          if (!stale) throw e;
          await this.openSession();
          res = await pushTracks(this.sessionId, body);
        }
        if (!res.sessionDescription) throw new RealtimeError("no answer from SFU");
        await pc.setRemoteDescription(new RTCSessionDescription(res.sessionDescription));
        return tr;
      } catch (e) {
        await this.rollback();
        try { tr.stop(); } catch { /* ignore */ }
        throw e;
      }
    });
    /* السلسلة نفسها لا تحمل الخطأ — وإلّا توقّفت كل الاشتراكات بعده —
       لكنّ المُنادي يستلمه كاملاً. */
    this.chain = run.then(() => {}, () => {});
    return run;
  }

  /* ════════════════════════════════════════════════════════
     مشاركة الشاشة — من متصفّح الحاسوب فقط
     ════════════════════════════════════════════════════════ */
  async startScreen(): Promise<ScreenResult> {
    if (!this.canShare()) return "forbidden";
    if (!this.pc) return "network";
    if (this.sharing) return "ok";
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getDisplayMedia) return "unsupported";

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 5, max: 5 }, width: { max: 1920 }, height: { max: 1080 } },
        audio: false,
      });
    } catch (e) {
      const n = (e as { name?: string })?.name ?? "";
      return n === "NotAllowedError" || n === "AbortError" ? "cancelled" : "unsupported";
    }
    const track = stream.getVideoTracks()[0];
    if (!track) return "cancelled";
    try { track.contentHint = "text"; } catch { /* متصفّح قديم */ }
    /* زرّ «إيقاف المشاركة» الذي يضعه المتصفّح نفسه */
    track.addEventListener("ended", () => { if (this.screenStream === stream) void this.stopScreen(); });

    this.lastError = "";
    try {
      if (this.screenTr && this.screenName && Date.now() - this.screenOffAt < TRACK_TTL) {
        await this.screenTr.sender.replaceTrack(track);   // مشاركة ثانية: بلا تفاوض
      } else {
        const name = `screen-${this.uid}-${Date.now()}`;
        this.screenTr = await this.publishLocal(track, name, { direction: "sendonly", sendEncodings: SCREEN_LAYERS });
        this.screenName = name;
        try {
          const params = this.screenTr.sender.getParameters();
          params.degradationPreference = "maintain-resolution";
          await this.screenTr.sender.setParameters(params);
        } catch { /* اختياري */ }
      }
      await this.waitConnected();
    } catch (e) {
      const err = e as { message?: string; code?: string };
      this.lastError = `screen: ${err.code ? err.code + " — " : ""}${err.message ?? String(e)}`;
      console.error("[BacZone screen] فشل نشر الشاشة:", e);
      stream.getTracks().forEach((t) => t.stop());
      return err.code === "screen_budget" || err.code === "screen_disabled" ? "budget" : "network";
    }
    if (this.destroyed) { stream.getTracks().forEach((t) => t.stop()); return "network"; }

    this.screenStream = stream;
    this.sharing = true;
    this.onScreenChange?.(stream);
    try {
      await update(this.myRef(), { screenSession: this.sessionId, screenTrack: this.screenName, screenPaused: null, screenDock: null });
    } catch (e) {
      console.error("[BacZone screen] تعذّر إعلان الشاشة:", e);
    }
    return "ok";
  }

  /** تبديل النافذة المشارَكة بلا قطع: المسار نفسه، والمشاهدون لا يلاحظون إلّا الصورة الجديدة */
  async switchScreen(): Promise<ScreenResult> {
    if (!this.sharing || !this.screenTr) return this.startScreen();
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 5, max: 5 }, width: { max: 1920 }, height: { max: 1080 } },
        audio: false,
      });
    } catch { return "cancelled"; }
    const track = stream.getVideoTracks()[0];
    if (!track) return "cancelled";
    try { track.contentHint = "text"; } catch { /* ignore */ }
    track.addEventListener("ended", () => { if (this.screenStream === stream) void this.stopScreen(); });
    try { await this.screenTr.sender.replaceTrack(this.screenPaused ? null : track); } catch {
      stream.getTracks().forEach((t) => t.stop());
      return "network";
    }
    const old = this.screenStream;
    this.screenStream = stream;
    old?.getTracks().forEach((t) => t.stop());
    this.onScreenChange?.(stream);
    return "ok";
  }

  /** إيقاف مؤقّت للشاشة: لا يُرسل شيء (ولا استهلاك)، والاستئناف فوريّ بلا نافذة اختيار */
  async setScreenPaused(paused: boolean) {
    if (!this.sharing || !this.screenTr || paused === this.screenPaused) return;
    const track = this.screenStream?.getVideoTracks()[0] ?? null;
    try {
      if (!paused && track && Date.now() - this.screenOffAt > TRACK_TTL) {
        /* توقّف طويل: الخادم حذف المسار، فننشر الشاشة بمسار جديد */
        const name = `screen-${this.uid}-${Date.now()}`;
        this.screenTr = await this.publishLocal(track, name, { direction: "sendonly", sendEncodings: SCREEN_LAYERS });
        this.screenName = name;
        await update(this.myRef(), { screenSession: this.sessionId, screenTrack: name });
      } else await this.screenTr.sender.replaceTrack(paused ? null : track);
    } catch { return; }
    if (paused) this.screenOffAt = Date.now();
    this.screenPaused = paused;
    this.onScreenPaused?.(paused);
    try { await update(this.myRef(), { screenPaused: paused ? true : null }); } catch { /* ignore */ }
  }

  async stopScreen() {
    const was = this.sharing || !!this.screenStream;
    this.sharing = false;
    if (!this.screenPaused) this.screenOffAt = Date.now();
    if (this.screenPaused) { this.screenPaused = false; this.onScreenPaused?.(false); }
    this.screenStream?.getTracks().forEach((t) => t.stop());
    this.screenStream = null;
    /* المسار يبقى على الخادم صامتاً بلا بيانات — المشاركة التالية بلا تفاوض */
    try { await this.screenTr?.sender.replaceTrack(null); } catch { /* ignore */ }
    if (was) this.onScreenChange?.(null);
    if (!this.destroyed) {
      try { await update(this.myRef(), { screenSession: null, screenTrack: null, screenPaused: null, screenDock: null }); } catch { /* ignore */ }
    }
  }

  /** الشاشة بجانب الأداة (شاشة ثانية) أو فوقها — يكتبها المشارِك أو صاحب
      الغرفة في عقدة المشارِك نفسها، فلا حاجة إلى حقل جديد في `stage`. */
  async setScreenDock(uid: string, dock: "main" | "side" | null) {
    /* لا نكتب في عقدة غائبة: `update` كانت ستُنشئ «شبحاً» في القائمة */
    if (uid !== this.uid && !this.lastSnapshot?.[uid]?.screenTrack) return;
    try {
      await update(ref(rtdb, `${this.voicePath()}/${uid}`), { screenDock: dock });
    } catch { /* ignore */ }
  }

  /** المشاهد يختار طبقة الشاشة عنده وحده: «f» كاملة أو «h» خفيفة */
  async setScreenLayer(uid: string, rid: "f" | "h") {
    const mid = this.screenMid.get(uid + SCREEN_SUFFIX);
    if (!mid || !this.sessionId) return;
    try { await updateTracks(this.sessionId, [{ mid, simulcast: { preferredRid: rid } }]); } catch { /* تبقى الطبقة الحالية */ }
  }

  /** إحصاءات الاستقبال لشاشة مشارِك — لاكتشاف الشبكة الضعيفة */
  async screenInboundStats(uid: string): Promise<{ lost: number; received: number; fps: number } | null> {
    const pc = this.pc;
    const mid = this.screenMid.get(uid + SCREEN_SUFFIX);
    if (!pc || !mid) return null;
    const tr = pc.getTransceivers().find((t) => t.mid === mid);
    if (!tr) return null;
    try {
      const stats = await tr.receiver.getStats();
      let out: { lost: number; received: number; fps: number } | null = null;
      stats.forEach((r) => {
        if (r.type === "inbound-rtp") {
          out = { lost: r.packetsLost ?? 0, received: r.packetsReceived ?? 0, fps: r.framesPerSecond ?? 0 };
        }
      });
      return out;
    } catch { return null; }
  }

  /** ينتظر اكتمال الاتصال بالخادم — الصوت لا يمرّ قبله */
  private waitConnected(): Promise<void> {
    const pc = this.pc;
    if (!pc) return Promise.reject(new Error("no pc"));
    const ok = () => pc.connectionState === "connected"
      || pc.iceConnectionState === "connected" || pc.iceConnectionState === "completed";
    if (ok()) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { cleanup(); reject(new Error("connect timeout")); }, CONNECT_TIMEOUT);
      const check = () => {
        if (ok()) { cleanup(); resolve(); }
        else if (pc.connectionState === "failed" || pc.connectionState === "closed") {
          cleanup(); reject(new Error(`connection ${pc.connectionState}`));
        }
      };
      const cleanup = () => {
        clearTimeout(timer);
        pc.removeEventListener("connectionstatechange", check);
        pc.removeEventListener("iceconnectionstatechange", check);
      };
      pc.addEventListener("connectionstatechange", check);
      pc.addEventListener("iceconnectionstatechange", check);
    });
  }

  /** يغلق التلميذ ميكروفونه — ويُطفئ مؤشّر النظام معه */
  async disableMic() {
    this.micOn = false;
    this.onMicChange?.(false);
    this.sent.at = Date.now();
    try { await this.sender?.replaceTrack(null); } catch { /* ignore */ }
    /* إيقاف المسار لا تعطيله: `enabled = false` يُبقي ضوء الميكروفون
       مضاءً في شريط النظام، فيظنّ التلميذ أنّنا نسمعه ونحن لا نسمع. */
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.localStream = null;
    try { await update(this.myRef(), { micOn: false }); } catch { /* ignore */ }
  }

  // ── أوامر المالك ──
  /** يمنح الإذن أو يسحبه. السحب يُغلق ميكروفون صاحبه فوراً عنده. */
  setAllowed(uid: string, allowed: boolean) {
    if (!this.isOwner) return;
    void update(ref(rtdb, `${this.voicePath()}/${uid}`), allowed ? { allowed: true } : { allowed: false, micOn: false })
      .catch((e) => console.error("[BacZone voice] تعذّر تغيير الإذن:", e));
  }
  ownerKick(uid: string) {
    if (!this.isOwner) return;
    void update(ref(rtdb, `${this.voicePath()}/${uid}`), { kicked: true })
      .catch((e) => console.error("[BacZone voice] تعذّر الإخراج:", e));
  }

  async leave() {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.disconnectTimer) clearTimeout(this.disconnectTimer);
    if (this.healTimer) clearTimeout(this.healTimer);
    if (this.watchTimer) clearInterval(this.watchTimer);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", this.onVisible);
    this.retryTimers.forEach((t) => clearTimeout(t));
    this.retryTimers.clear();

    /* لا نمسح إلّا حضورنا **نحن**: إن كانت نسخةٌ أحدث (إعادة اتصال،
       أو تبويب آخر) قد كتبت فوقه، فمسحه يُخفيها عن الصفّ كلّه.
       ويجري قبل إلغاء المستمع لأنّ المعاملة تبدأ من النسخة المحلّية. */
    try {
      await runTransaction(this.myRef(), (cur: VoiceParticipant | null) =>
        cur && cur.cid === this.cid ? null : undefined,
      );
    } catch { /* ignore */ }

    this.unsubVoice?.();
    this.unsubConn?.();
    this.localStream?.getTracks().forEach((t) => t.stop());
    this.screenStream?.getTracks().forEach((t) => t.stop());
    if (this.sharing) this.onScreenChange?.(null);
    this.screenStream = null;
    this.screenTr = null;
    this.sharing = false;
    this.screenMid.clear();
    try { this.pc?.close(); } catch { /* ignore */ }
    this.pc = null;
    this.localStream = null;
    this.sender = null;
    this.published = false;
    this.micOn = false;
    this.remoteStreams.clear();
    this.subscribed.clear();
    this.pending.clear();
    this.midToUid.clear();
    this.orphanTracks.clear();
    this.onLeave?.();
  }
}

/* ════════════════════════════════════════════════════════════
   سياق صوتيّ واحد للصفحة كلّها

   Safari يحدّ عدد السياقات المتزامنة (أربعة تقريباً) ثمّ **يرمي**،
   والسياق يُنشأ معلّقاً على iOS حتى يُستأنف داخل إيماءة مستخدم.
   ════════════════════════════════════════════════════════════ */
let sharedCtx: AudioContext | null = null;
let ctxUsers = 0;

function getSharedCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || (window as any).webkitAudioContext;
  if (!AC) return null;
  if (!sharedCtx || sharedCtx.state === "closed") sharedCtx = new AC();
  if (sharedCtx.state === "suspended") void sharedCtx.resume().catch(() => {});
  return sharedCtx;
}

/** يُستدعى من أيّ إيماءة مستخدم: يفكّ الصوت المحجوب في iOS وChrome معاً */
export function unlockAudio() {
  const ctx = getSharedCtx();
  if (ctx && ctx.state === "suspended") void ctx.resume().catch(() => {});
  if (typeof document === "undefined") return;
  document.querySelectorAll<HTMLAudioElement>("audio[data-bz-voice]").forEach((a) => {
    if (a.paused) void a.play().catch(() => {});
  });
}

/**
 * يراقب مستوى الصوت.
 * `cb` يُستدعى فقط حين تتغيّر حالة «يتكلّم» (فلا يُغرق React بإعادة الرسم)،
 * و`onLevel` يُستدعى كل إطار بقيمة 0..1 — لتحريك حلقة الميكروفون مباشرةً
 * عبر متغيّر CSS بلا أيّ إعادة رسم.
 */
export function monitorLevel(
  stream: MediaStream,
  cb: (speaking: boolean) => void,
  onLevel?: (level: number) => void,
): () => void {
  const ctx = getSharedCtx();
  if (!ctx) return () => {};
  ctxUsers++;

  let src: MediaStreamAudioSourceNode;
  try {
    src = ctx.createMediaStreamSource(stream);
  } catch {
    ctxUsers--;
    return () => {};
  }

  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = 0.6;
  src.connect(analyser);
  const data = new Uint8Array(analyser.frequencyBinCount);
  let raf = 0;
  let last = false;
  let smooth = 0;
  let quietFrames = 0;
  const tick = () => {
    analyser.getByteFrequencyData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) sum += data[i];
    const avg = sum / data.length;
    smooth = smooth * 0.7 + Math.min(1, avg / 60) * 0.3;
    onLevel?.(smooth);
    /* تأخير قصير قبل «توقّف عن الكلام»: بلا هذا يرمش المؤشّر بين
       الكلمات فيبدو الصوت متقطّعاً وهو ليس كذلك. */
    const loud = avg > 12;
    quietFrames = loud ? 0 : quietFrames + 1;
    const speaking = loud || (last && quietFrames < 18);
    if (speaking !== last) {
      last = speaking;
      cb(speaking);
    }
    raf = requestAnimationFrame(tick);
  };
  tick();

  return () => {
    cancelAnimationFrame(raf);
    try { src.disconnect(); analyser.disconnect(); } catch { /* ignore */ }
    onLevel?.(0);
    ctxUsers--;
    if (ctxUsers <= 0) {
      ctxUsers = 0;
      sharedCtx?.close().catch(() => {});
      sharedCtx = null;
    }
  };
}

