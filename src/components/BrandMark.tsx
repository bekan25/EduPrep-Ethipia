export function BrandMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`${className} drop-shadow-[0_2px_8px_rgba(16,185,129,0.28)]`}
    >
      <defs>
        <linearGradient id="eduprep-cap-grad" x1="13" y1="19" x2="27" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#06B6D4" />
        </linearGradient>
      </defs>
      <rect
        x="1"
        y="1"
        width="38"
        height="38"
        rx="11"
        className="fill-[#0B1224] stroke-white/20 dark:fill-white/[0.06] dark:stroke-white/20"
        strokeWidth="1.25"
      />
      <path d="M9 16.5L20 11L31 16.5L20 22L9 16.5Z" fill="#F8FAFC" />
      <path
        d="M13.5 19.6V25.2C13.5 25.2 16.4 28 20 28C23.6 28 26.5 25.2 26.5 25.2V19.6L20 22.8L13.5 19.6Z"
        fill="url(#eduprep-cap-grad)"
      />
      <path
        d="M29.5 17.5V25"
        stroke="#06B6D4"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <circle cx="29.5" cy="26.5" r="1.5" fill="#10B981" />
    </svg>
  );
}
