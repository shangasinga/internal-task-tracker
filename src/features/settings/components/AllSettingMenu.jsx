import { UserPlusIcon, UsersIcon, UserGroupIcon } from '@heroicons/react/24/outline';

const CARDS = [
  {
    id: 'invite',
    title: 'Invite users',
    description: 'Pre-enroll teammates by email. They receive access on first SunKing login.',
    icon: UserPlusIcon,
    accent: 'bg-amber-50 text-amber-700',
    cta: 'Send invite',
    primary: true,
  },
  {
    id: 'invited',
    title: 'Pending invites',
    description: 'View users who have been invited but have not signed in yet.',
    icon: UsersIcon,
    accent: 'bg-sky-50 text-sky-700',
    cta: 'View pending',
  },
  {
    id: 'active',
    title: 'Active users',
    description: 'Manage roles, deactivate accounts, and review access.',
    icon: UserGroupIcon,
    accent: 'bg-emerald-50 text-emerald-700',
    cta: 'Manage users',
  },
];

function AllSettingMenu({ setActiveTab }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {CARDS.map((card) => (
        <button
          key={card.id}
          type="button"
          onClick={() => setActiveTab(card.id)}
          className="card card-hover p-5 text-left group"
        >
          <div className={`inline-flex p-2.5 rounded-xl ${card.accent} mb-4`}>
            <card.icon className="h-6 w-6" />
          </div>
          <h3 className="text-base font-bold text-slate-900 group-hover:text-amber-800 transition-colors">
            {card.title}
          </h3>
          <p className="text-sm text-slate-500 mt-2 leading-relaxed">{card.description}</p>
          <span
            className={`inline-block mt-4 text-sm font-semibold ${
              card.primary ? 'text-amber-700' : 'text-slate-600'
            }`}
          >
            {card.cta} →
          </span>
        </button>
      ))}
    </div>
  );
}

export default AllSettingMenu;
