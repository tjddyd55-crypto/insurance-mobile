import { SavedAddressSearchField } from "../../components/SavedAddressSearchField";
import { AppText, Button, Inline, Stack, TextField } from "../../design-system";
import {
  createEmptyFireInsuranceLocation,
  type CustomerFireInsuranceLocationFormItem,
} from "./customerFireInsuranceLocationsApi";

type Props = {
  items: CustomerFireInsuranceLocationFormItem[];
  onChange: (next: CustomerFireInsuranceLocationFormItem[]) => void;
  disabled?: boolean;
  onInputFocus?: () => void;
};

export function CustomerFireInsuranceLocationsEditor({
  items,
  onChange,
  disabled = false,
  onInputFocus,
}: Props) {
  const updateAt = (index: number, next: CustomerFireInsuranceLocationFormItem) => {
    const copy = [...items];
    copy[index] = next;
    onChange(copy);
  };

  const removeAt = (index: number) => {
    const next = items.filter((_, i) => i !== index);
    onChange(next.length > 0 ? next : [createEmptyFireInsuranceLocation()]);
  };

  const addItem = () => {
    onChange([...items, createEmptyFireInsuranceLocation()]);
  };

  return (
    <Stack gap="md">
      {items.map((item, index) => (
        <Stack
          key={item.id != null ? `id-${item.id}` : `idx-${index}`}
          gap="sm"
          style={{ alignSelf: "stretch" }}
        >
          <Inline justify="space-between" align="center">
            <AppText variant="bodyStrong">소재지 {index + 1}</AppText>
            <Button
              label="삭제"
              size="sm"
              variant="ghost"
              disabled={disabled}
              onPress={() => removeAt(index)}
            />
          </Inline>
          <SavedAddressSearchField
            savedAddress={item.address}
            onSavedAddressChange={(address) => updateAt(index, { ...item, address })}
            disabled={disabled}
            onInputFocus={onInputFocus}
          />
          <TextField
            label="메모"
            multiline
            value={item.memo}
            editable={!disabled}
            onChangeText={(value) => updateAt(index, { ...item, memo: value })}
            onFocus={onInputFocus}
          />
        </Stack>
      ))}
      <Button
        label="+ 소재지 추가"
        variant="secondary"
        disabled={disabled}
        onPress={addItem}
      />
    </Stack>
  );
}
