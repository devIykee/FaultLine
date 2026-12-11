/** Seismic trace with the red slash. */
export function Logo() {
  return (
    <span className="grid h-10 w-10 place-items-center rounded-[12px] bg-ink" aria-hidden="true">
      <svg width="22" height="16" viewBox="0 0 22 16" fill="none">
        <path
          d="M1 9h4l2-5 3 10 3-12 2 7h6"
          stroke="#fff"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="M15 15 20 1" stroke="#E88E6E" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    </span>
  );
}
