import { Link } from "react-router-dom";
import InfoPageShell from "../../components/static/InfoPageShell.jsx";
import { PageHead } from "../../components/ui/PageHead.jsx";

const PLANS = [
  { key: "free", label: "Free" },
  { key: "premium", label: "Premium" },
  { key: "pro", label: "Pro" },
  { key: "pro_plus", label: "Pro+" },
];

const YES = <strong>Yes</strong>;
const NO = <span className="text-text-muted">No</span>;

// One row per feature; values keyed by plan. `note` renders under the label.
const FEATURES = [
  { label: "Followed shows", values: { free: "3", premium: "10 combined", pro: "100", pro_plus: "100" } },
  { label: "Followed movies", values: { free: "1", premium: "(shows + movies)", pro: "100", pro_plus: "100" } },
  { label: "Watchlists", values: { free: "1", premium: "3", pro: "10", pro_plus: "10" } },
  {
    label: "Profile stats",
    note: "Ratings total, average and distribution are shown on every plan",
    values: { free: "Basics", premium: "+ Top genres", pro: "+ Decades, monthly heatmap", pro_plus: "+ Decades, monthly heatmap" },
  },
  {
    label: "Your streaming services",
    note: "“On Your Services” rows, the My Services page, service-filtered suggestions",
    values: { free: NO, premium: NO, pro: YES, pro_plus: YES },
  },
  { label: "Custom photo avatar", values: { free: NO, premium: NO, pro: YES, pro_plus: YES } },
  { label: "Ads *", values: { free: "Yes", premium: "Yes", pro: "Yes", pro_plus: <strong>No ads</strong> } },
];

// Comparison table from `md`; one list per plan below it (a 5-column table is
// unreadable on a phone).
function PlansTable() {
  return (
    <>
      <table className="hidden w-full border-collapse text-left text-sm md:table">
        <thead>
          <tr className="border-b border-border-strong">
            <th className="py-2 pr-4 font-semibold text-text-muted">Feature</th>
            {PLANS.map((p) => <th key={p.key} className="px-3 py-2 text-base font-extrabold text-white">{p.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {FEATURES.map((f) => (
            <tr key={f.label} className="border-b border-border">
              <th scope="row" className="py-3 pr-4 align-top font-semibold text-white">
                {f.label}
                {f.note && <span className="block text-xs font-normal text-text-muted">{f.note}</span>}
              </th>
              {PLANS.map((p) => <td key={p.key} className="px-3 py-3 align-top text-text">{f.values[p.key]}</td>)}
            </tr>
          ))}
        </tbody>
      </table>

      <div className="space-y-6 md:hidden">
        {PLANS.map((p) => (
          <div key={p.key}>
            <p className="border-b border-border-strong pb-2 text-base font-extrabold text-white">{p.label}</p>
            <dl className="text-sm">
              {FEATURES.map((f) => (
                <div key={f.label} className="flex items-start justify-between gap-3 border-b border-border py-2">
                  <dt className="text-text-muted">{f.label}</dt>
                  <dd className="text-right text-text">{f.values[p.key]}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </>
  );
}

const PRO_30 = "Pro, 30 days";
const PREMIUM_30 = "Premium, 30 days";

const REWARD_ROWS = [
  { situation: "Fewer than 5,000 Early Adopters so far, so the pool still has open seats", you: PRO_30, friend: PRO_30 },
  { situation: <>All 5,000 Early Adopter seats are taken, and <strong>you</strong> are an Early Adopter</>, you: PRO_30, friend: PREMIUM_30 },
  { situation: <>All 5,000 Early Adopter seats are taken, and <strong>you</strong> are not an Early Adopter</>, you: PREMIUM_30, friend: PREMIUM_30 },
];

function RewardsTable() {
  return (
    <>
      <table className="hidden w-full border-collapse text-left text-sm sm:table">
        <thead>
          <tr className="border-b border-border-strong text-text-muted">
            <th className="py-2 pr-4 font-semibold">Situation</th>
            <th className="px-3 py-2 font-semibold">You get</th>
            <th className="px-3 py-2 font-semibold">Your friend gets</th>
          </tr>
        </thead>
        <tbody>
          {REWARD_ROWS.map((r) => (
            <tr key={`${r.you} ${r.friend}`} className="border-b border-border">
              <td className="py-3 pr-4 align-top text-text">{r.situation}</td>
              <td className="px-3 py-3 align-top font-bold text-white">{r.you}</td>
              <td className="px-3 py-3 align-top font-bold text-white">{r.friend}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="border-t border-border-strong sm:hidden">
        {REWARD_ROWS.map((r) => (
          <div key={`${r.you} ${r.friend}`} className="border-b border-border py-3 text-sm">
            <p className="text-text">{r.situation}</p>
            <div className="mt-2 grid grid-cols-2 gap-3 text-xs">
              <p className="text-text-muted">You get <strong className="block">{r.you}</strong></p>
              <p className="text-text-muted">Your friend gets <strong className="block">{r.friend}</strong></p>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function SubscriptionPage({ session }) {
  return (
    <>
      <PageHead
        title="Plans & perks"
        description="watchpapa is free. See what Free, Premium, Pro and Pro+ include, how the first 5,000 accounts get lifetime Premium, and how referrals and reward codes earn upgrades."
        path="/subscription"
      />
      <InfoPageShell
        session={session}
        breadcrumbs={[{ label: "Plans", to: "/subscription" }]}
        title="Plans & perks"
        lead="watchpapa is free, and there is nothing to buy yet. Bigger plans are earned: by joining early, inviting friends, or redeeming a code."
      >
        <h2>What each plan includes</h2>
        <PlansTable />
        <p className="muted">* Ads are not live. The column reflects what each plan will include if advertising is ever introduced.</p>
        <p>
          Everything else is the same on every plan: unlimited ratings, the rewatch diary, “Suggested for you”, content language and country settings, watch regions and the Where to watch panel, poster avatars, observing people, share cards, import and export, and home-page customisation.
        </p>
        <p className="muted">
          Your current plan, and when a temporary upgrade ends, is shown under <strong>Settings → Plan & rewards</strong> and in your account menu.
        </p>

        <h2>Early Adopters</h2>
        <p>
          The first 5,000 people to join watchpapa receive <strong>lifetime Premium</strong>, no action needed. If you signed up early, your plan badge in the account menu says <strong>Early Adopter</strong>.
        </p>
        <p>Early adopters keep Premium permanently: when a temporary upgrade from a referral or a code runs out, they fall back to Premium rather than Free.</p>

        <h2>Invite a friend, both get rewarded</h2>
        <p>
          Your personal referral code and invite link are under <strong>Settings → Plan & rewards</strong> and in your account menu under <strong>Invite friends</strong>. Share either. Once your friend joins and gets active, you both receive a 30-day plan upgrade.
        </p>

        <h3>What you both get</h3>
        <p className="muted">Rewards depend on how many <strong>Early Adopter</strong> accounts exist (cap 5,000), not on whether you are on Free, Premium or Pro today.</p>
        <RewardsTable />
        <p className="muted">A timed upgrade never replaces a better plan you already have: if you’re already on Pro, a Premium reward simply doesn’t apply.</p>

        <h3>How your friend qualifies</h3>
        <p>To make sure rewards go to real people, your friend needs to:</p>
        <ul>
          <li><span>Follow at least <strong>3 shows or upcoming movies</strong> (titles that have already been released, or shows that have ended, can’t be newly followed).</span></li>
          <li><span>Sign in on at least <strong>2 different days</strong>.</span></li>
        </ul>

        <p>
          <strong>Rewards are not instant.</strong> Neither of you receives the upgrade until your friend has done both. The moment they have, both upgrades are applied automatically, no action needed from either side.
        </p>

        <h3>Refer 10 friends, get Pro for life</h3>
        <p>Early adopters whose referrals complete the steps above 10 or more times earn <strong>lifetime Pro</strong>. This milestone is available while watchpapa remains free to use.</p>

        <h2>Reward codes</h2>
        <p>Occasionally we run promotions with reward codes. Enter one under <strong>Settings → Plan & rewards → Claim a reward code</strong>. Each code can be used once per account.</p>

        <h2>How to use a referral code</h2>
        <p>You can enter a friend’s code two ways:</p>
        <ul>
          <li><span>Click a referral link your friend shared, the code is filled in automatically on the sign-up form.</span></li>
          <li><span>Or paste their code into the optional <strong>referral or gift code</strong> field on the second step of sign-up. It also works if you sign up with Google or GitHub.</span></li>
        </ul>
        <p className="muted">Each account can use only one referral code, and only at sign-up.</p>

        <h2>When an upgrade ends</h2>
        <p>
          You drop back to Premium if you’re an Early Adopter, otherwise to Free. Nothing is deleted. If you’re then following more titles than your plan allows, the Releases Radar pauses until you unfollow enough on the <Link to="/follows">Follows page</Link>; extra watchlists are kept, you just can’t create new ones until you’re under the limit.
        </p>
        <p className="muted">Fair play: rewards obtained through fake or duplicate accounts are revoked. See the <Link to="/terms">Terms of Use</Link>.</p>
      </InfoPageShell>
    </>
  );
}

export default SubscriptionPage;
