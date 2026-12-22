# AI Campus Flow — Supabase setup (Step 2)

Ye guide AI Campus Flow ko Supabase (database + login) se jorne ke liye hai.
Website pehle ki tarah **static files** hi rehti hai (Coolify par same deploy).

> `config.js` khali chhor dein to app **local demo mode** mein chalti hai
> (data sirf us browser mein). URL + key daalte hi **cloud mode** shuru.

---

## 1. Supabase project banayein

1. https://supabase.com/dashboard → **New project**
2. Name: `ai-campus-flow` · Region: **South Asia (Mumbai) – ap-south-1** (Pakistan ke qareeb)
3. Database password mehfooz jagah save kar lein.

## 2. Database (SQL) chalayein

1. Dashboard → **SQL Editor** → **New query**
2. `supabase/schema.sql` ki poori file paste karein → **Run**
3. "Success. No rows returned" aana chahiye. (Script dobara chalana bhi safe hai.)

Is se ye banta hai: `schools, profiles, students, teachers, teacher_assignments,
attendance_records, fees, fines, complaints, homework, exam_results, inquiries,
school_settings, audit_logs` — sab par **Row Level Security** (har school sirf
apna data dekhe; teacher sirf apni classes; parent sirf apna bachcha).

## 3. Login settings

Dashboard → **Authentication**:

- **Sign In / Providers → Email**: Enabled.
  - *Confirm email* ON rakhein (Principal email confirm karega).
- **URL Configuration**:
  - Site URL: `https://aicampusflow.com`
  - Redirect URLs: `https://aicampusflow.com/**` aur (subdomains ke liye) `https://*.aicampusflow.com/**`

**Naye school kaun banata hai?**

- *Self-service:* login screen par "Create a school account" se school khud bane.
  "Allow new users to sign up" ON rahe.
- *Sirf OptiSignals banaye (recommended for paid tiers):*
  "Allow new users to sign up" **OFF** kar dein. Phir har naye school ke liye:
  1. Authentication → Users → **Add user** → Principal ka email + password, "Auto confirm" ✓
  2. SQL Editor mein:
     ```sql
     select public.admin_create_school('principal@blooming.pk', 'Blooming School', 'blooming', 'Principal Name');
     ```
  Principal us email + password se login karega. Baqi staff / students ke logins app se bante hain
  (ye signup band hone par bhi kaam karta hai).

## 4. Edge Functions deploy karein

Do functions hain (folder `supabase/functions/`):

| Function | Kaam |
|---|---|
| `manage-account` | Teacher / student / staff logins banana, password reset, login hatana — role check ke saath |
| `school-events` | WhatsApp alerts n8n tak bhejna (n8n ka URL aur secret sirf server par) |

**Supabase CLI se (recommended):**

```bash
npm i -g supabase            # ya: brew install supabase/tap/supabase
supabase login
cd OptiSignals-School-Management
supabase link --project-ref <PROJECT-REF>   # Project Settings → General → Reference ID

supabase functions deploy manage-account
supabase functions deploy school-events

supabase secrets set \
  N8N_WEBHOOK_URL="https://n8n.optisignals.com/webhook/school-events" \
  N8N_WEBHOOK_SECRET="<lamba-random-secret>" \
  USER_EMAIL_DOMAIN="users.aicampusflow.com"
```

Random secret banane ke liye: `openssl rand -hex 32`

*(Dashboard se bhi ho sakta hai: Edge Functions → Deploy a new function → Via Editor →
naam same rakhein aur `index.ts` ka code paste karein. Secrets: Edge Functions → Secrets.)*

`SUPABASE_URL` aur `SUPABASE_SERVICE_ROLE_KEY` Supabase khud deta hai — inhein set na karein.

## 5. `config.js` mein URL aur key daalein

Dashboard → **Project Settings → API** (ya **API Keys**):

```js
window.AICF_CONFIG = {
    supabaseUrl: "https://<PROJECT-REF>.supabase.co",     // Project URL
    supabaseAnonKey: "eyJhbGciOi... / sb_publishable_...", // anon public / publishable key
    appDomain: "aicampusflow.com",
    userEmailDomain: "users.aicampusflow.com",            // = USER_EMAIL_DOMAIN secret
    attendanceDays: 62
};
```

- **anon / publishable** key public hoti hai — website mein rakhna theek hai (RLS hifazat karta hai).
- **service_role / secret** key KABHI `config.js` ya kisi website file mein na daalein.

Phir files Coolify par deploy karein (pehle jaisa).

## 6. n8n webhook update

Pehle browser seedha n8n ko call karta tha. Ab sirf `school-events` function call karta hai, aur
har request mein header aata hai:

```
X-AICF-Secret: <N8N_WEBHOOK_SECRET>
```

n8n Webhook node → **Authentication: Header Auth** → credential: Name `X-AICF-Secret`,
Value = wahi secret. (Purana `Authorization: Bearer …` ab nahi aata.)

Payload mein pehle wale fields ke ilawa ab ye bhi hain:
`school {id, name, code}`, `sent_by {name, username, role}`, `sent_at`.

## 7. Har school ka apna address (optional)

School code login screen par likha ja sakta hai — subdomain zaroori nahi.
Agar `sirsyed.aicampusflow.com` jaisa address chahiye:

1. DNS: `*.aicampusflow.com` → A record → Coolify server ka IP
2. Coolify app → Domains: `https://aicampusflow.com,https://*.aicampusflow.com`
   (wildcard SSL ke liye Coolify / Traefik mein DNS challenge set karna hota hai)
3. Us address par login screen ka "School code" khud bhar jata hai aur chhup jata hai.

## 8. Pehla test

1. `https://aicampusflow.com` → **Create a school account** → school + Principal email.
2. Email confirm → sign in (email + password).
3. Teachers → Add Teacher → login card (username + password) → WhatsApp par bhejein.
4. Teacher phone par: School code + username + password → apni class mein student add kare.
5. Principal PC par Students page: teacher ka student ~1 minute mein (ya page khulte hi) aa jata hai.
6. Parent: student ke login se → sirf apna bachcha.
7. Settings → WhatsApp Alerts → Send Test Message → n8n mein event aaye.

## Data kaise sync hota hai

- Har save foran Supabase jata hai (sirf badli hui rows). Top bar ka ☁ icon:
  hara = saved, peela = saving, laal = offline (internet aate hi khud upload).
- Doosre device ki tabdeeli Realtime se aati hai (aur har 60 second / app kholne par check);
  jab koi form khula na ho, page khud refresh hota hai.
- Do devices ek hi waqt mein naya record banayein to dono bachte hain (id clash khud theek hota hai).
- Logout par us device ka cache saaf ho jata hai.

## Abhi ki hadood (limits)

- **Books & Syllabus** aur vendors abhi demo / memory mein hain (Supabase mein nahi jate).
- Fee "Paid/Pending" har mahine khud reset nahi hota (monthly billing alag feature hai).
- Har device par attendance ke pichle 62 din rehte hain (purane din Supabase mein mehfooz).
- Local demo mode ka purana data cloud mein khud upload nahi hota.
