/** 아직 안 본 업데이트 표시. 장식이 아니라 정보라서 스크린리더에도 읽힌다. */
function NewBadge({ className = "" }: { className?: string }) {
  return (
    <span
      aria-label="새 업데이트"
      className={`inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] leading-none font-bold text-white ${className}`}
    >
      N
    </span>
  );
}

export default NewBadge;
