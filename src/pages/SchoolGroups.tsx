import { ResourcePage, type Field } from '@/components/core/ResourcePage';

const fields: Field[] = [
  { key: 'name', label: 'Group name', required: true },
  { key: 'description', label: 'Description', type: 'textarea' },
  { key: 'subscription_tier', label: 'Subscription tier', options: ['essential', 'prestige', 'legacy'], default: 'legacy' },
  { key: 'province', label: 'Province' },
  { key: 'city', label: 'City' },
  { key: 'address', label: 'Address', type: 'textarea' },
  { key: 'status', label: 'Status', options: ['active', 'inactive'], default: 'active' },
];

const columns = [
  { key: 'name', label: 'Group name' },
  { key: 'group_code', label: 'Group code' },
  { key: 'subscription_tier', label: 'Subscription tier' },
  { key: 'member_schools', label: 'Schools' },
  { key: 'status', label: 'Status' },
];

export default function SchoolGroups() {
  return (
    <ResourcePage
      title="School Groups"
      endpoint="/school-groups"
      fields={fields}
      columns={columns}
    />
  );
}
