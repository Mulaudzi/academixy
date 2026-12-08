import { ArrowUpRight } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function SmsPortalLink() {
  return <Button asChild variant="outline">
    <a href="https://sms.ieosuia.com/" referrerPolicy="no-referrer">
      IEOSUIA SMS Portal <ArrowUpRight aria-hidden="true" className="ml-2 h-4 w-4" />
    </a>
  </Button>;
}
