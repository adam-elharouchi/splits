/** L-shaped crop marks just outside each sheet corner; each vertex points at its corner. */
const CORNERS = [
  { id: "tl", d: "M0 11.5H11.5V0" },
  { id: "tr", d: "M12 11.5H0.5V0" },
  { id: "bl", d: "M0 0.5H11.5V12" },
  { id: "br", d: "M12 0.5H0.5V12" },
];

export function CropMarks() {
  return (
    <>
      {CORNERS.map((c) => (
        <svg key={c.id} className={`crop crop--${c.id}`} viewBox="0 0 12 12" aria-hidden="true">
          <path d={c.d} />
        </svg>
      ))}
    </>
  );
}
