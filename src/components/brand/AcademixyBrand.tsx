import { cn } from "@/lib/utils";

const asset = (name: string) => `${import.meta.env.BASE_URL}branding/${name}`;

type BrandImageProps = {
  className?: string;
  decorative?: boolean;
};

export function AcademixyIcon({ className, decorative = false }: BrandImageProps) {
  return (
    <img
      src={asset("academixy-icon-192.png")}
      alt={decorative ? "" : "Academixy"}
      aria-hidden={decorative || undefined}
      className={cn("object-contain", className)}
    />
  );
}

export function AcademixyLogo({ className, decorative = false }: BrandImageProps) {
  return (
    <img
      src={asset("academixy-logo.png")}
      alt={decorative ? "" : "Academixy"}
      aria-hidden={decorative || undefined}
      className={cn("object-contain", className)}
    />
  );
}
