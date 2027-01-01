import { useEffect, useRef } from "react";

const pictures = {
  admin: ["school-campus", "School buildings and campus grounds"],
  teacher: ["teacher-student", "A teacher working with a student"],
  parent: ["students-sports", "Students playing sports outdoors"],
  student: ["classroom-students", "Students learning together in a classroom"],
} as const;

export function CampusPhoto({ role, hero = false }: { role: keyof typeof pictures; hero?: boolean }) {
  const [file, alt] = pictures[role];
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = frame.current!;
    const area = hero ? box.parentElement! : box;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let x = 0, y = 0, raf = 0;
    function draw() {
      raf = 0;
      const rect = box.getBoundingClientRect();
      const depth = Math.max(-1, Math.min(1, 1 - 2 * rect.bottom / (innerHeight + rect.height)));
      box.style.setProperty("--photo-shift", "translate("+x*22+"px,"+(y*22+depth*32)+"px)");
      if (hero) area.style.setProperty("--card-turn", "rotateX("+(-9*y)+"deg) rotateY("+x*9+"deg)");
    }
    function schedule() {
      if (!raf && !reduced.matches) raf = requestAnimationFrame(draw);
    }
    function move(event: PointerEvent) {
      if (event.pointerType !== "mouse" || reduced.matches) return;
      const r = area.getBoundingClientRect();
      x = 2*(event.clientX-r.left)/r.width-1;
      y = 2*(event.clientY-r.top)/r.height-1;
      schedule();
    }
    function reset() { x = y = 0; schedule(); }
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerleave", reset);
    window.addEventListener("scroll", schedule, { passive: true });
    reduced.addEventListener("change",reset);
    schedule();
    return () => {
      cancelAnimationFrame(raf);
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", reset);
      window.removeEventListener("scroll", schedule);
      reduced.removeEventListener("change", reset);
    };
  }, [hero]);
  const widths = role === "teacher" ? [640,1024] : [640,1100,1920];
  return <div ref={frame} className={hero ? "campus-photo absolute inset-0" : "campus-photo relative h-52 md:h-72 rounded-2xl"}>
    <img src={"/landing/"+file+"-640.webp"} alt={alt} loading={hero ? "eager" : "lazy"}
      sizes={hero || role === "parent" ? "100vw" : "(min-width:1024px) 55vw, 100vw"}
      srcSet={widths.map(w => "/landing/"+file+"-"+w+".webp "+w+"w").join(", ")} />
  </div>;
}
