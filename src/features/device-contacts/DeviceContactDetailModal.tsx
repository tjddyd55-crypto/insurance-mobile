import {
  AppText,
  Badge,
  Button,
  Inline,
  ModalShell,
  Stack,
} from '../../design-system';
import { customersForContact } from './deviceContactMatch';
import { buildDeviceContactDialUrl } from './deviceContactRegistration';
import type { CustomerPhoneRef, DeviceContactRecord } from './deviceContactTypes';

type DeviceContactDetailModalProps = {
  contact: DeviceContactRecord | null;
  customers: readonly CustomerPhoneRef[];
  onClose: () => void;
  onCall: (phone: string) => void;
  onSms: (phone: string) => void;
  onOpenCustomer: (customerId: number) => void;
};

export function DeviceContactDetailModal({
  contact,
  customers,
  onClose,
  onCall,
  onSms,
  onOpenCustomer,
}: DeviceContactDetailModalProps) {
  const candidates = contact ? customersForContact(contact, customers) : [];
  const primaryCandidate = candidates[0];
  return (
    <ModalShell
      open={contact != null}
      title={contact?.displayName.trim() || '이름 없음'}
      presentation="fullscreen"
      onRequestClose={onClose}
    >
      {contact ? (
        <Stack gap="md">
          <Badge label={candidates.length ? '기존 고객' : '미등록'} tone={candidates.length ? 'success' : 'default'} />
          <Fact label="회사" value={contact.organization || '회사 없음'} />
          <PhoneList contact={contact} onCall={onCall} onSms={onSms} />
          <CandidateList candidates={candidates} onOpenCustomer={onOpenCustomer} />
          {contact.matchState === 'customer' && primaryCandidate ? (
            <Button label="고객 보기" variant="secondary" onPress={() => onOpenCustomer(primaryCandidate.id)} />
          ) : null}
        </Stack>
      ) : null}
    </ModalShell>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <Stack gap="xs">
      <AppText variant="caption" color="textMuted">{label}</AppText>
      <AppText variant="body">{value}</AppText>
    </Stack>
  );
}

function PhoneList({
  contact,
  onCall,
  onSms,
}: {
  contact: DeviceContactRecord;
  onCall: (phone: string) => void;
  onSms: (phone: string) => void;
}) {
  return (
    <Stack gap="sm">
      <AppText variant="bodyStrong">전화번호</AppText>
      {contact.phones.map((phone, index) => (
        <PhoneRow key={`${phone}-${index}`} phone={phone} onCall={onCall} onSms={onSms} />
      ))}
    </Stack>
  );
}

function PhoneRow({
  phone,
  onCall,
  onSms,
}: {
  phone: string;
  onCall: (phone: string) => void;
  onSms: (phone: string) => void;
}) {
  const callable = buildDeviceContactDialUrl(phone, 'tel') != null;
  return (
    <Stack gap="xs">
      <AppText variant="body">{phone}</AppText>
      <Inline gap="sm">
        <Button label="전화" size="sm" disabled={!callable} onPress={() => onCall(phone)} />
        <Button label="문자" size="sm" variant="secondary" disabled={!callable} onPress={() => onSms(phone)} />
      </Inline>
    </Stack>
  );
}

function CandidateList({
  candidates,
  onOpenCustomer,
}: {
  candidates: { id: number; name: string }[];
  onOpenCustomer: (customerId: number) => void;
}) {
  if (candidates.length === 0) {
    return null;
  }
  return (
    <Stack gap="sm">
      <AppText variant="bodyStrong">고객 후보</AppText>
      {candidates.map((candidate) => (
        <Button
          key={candidate.id}
          label={`${candidate.name} 보기`}
          variant="secondary"
          onPress={() => onOpenCustomer(candidate.id)}
        />
      ))}
    </Stack>
  );
}
