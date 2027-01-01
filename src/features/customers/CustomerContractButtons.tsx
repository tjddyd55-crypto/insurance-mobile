import { Button, Inline } from '../../design-system';
import type { CustomerContractStatus } from './types';

export function CustomerContractButtons({ value, onChange }: {
  value: CustomerContractStatus;
  onChange: (value: CustomerContractStatus) => void;
}) {
  return (
    <Inline gap="xs">
      <Button label="계약고객" size="sm" singleChoice variant={value === 'CONTRACTED' ? 'selected' : 'secondary'}
        accessibilityState={{ selected: value === 'CONTRACTED' }} onPress={() => onChange('CONTRACTED')} />
      <Button label="미계약고객" size="sm" singleChoice variant={value === 'UNCONTRACTED' ? 'selected' : 'secondary'}
        accessibilityState={{ selected: value === 'UNCONTRACTED' }} onPress={() => onChange('UNCONTRACTED')} />
    </Inline>
  );
}
