import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { useWorkspace } from '@/features/auth/session';
import { useTerms } from '@/features/mode/useTerms';
import { can, levelOf } from '@/lib/permissions';
import { phoneOk, phoneToSave } from '@/lib/phone';
import { spacing, useThemeMode } from '@/theme';
import { Button, Chip, FormError, ListRow, SearchBar, Text, TextField } from '@/ui';

import { useCustomers, useMyClients, useSaveCustomer } from './api';
import { FlagBadges } from './FlagBadges';
import { useCustomerFlags } from './flags';
import { MemberBadge } from './MemberBadge';
import { customerLine, customerNo } from './number';
import { phoneVerdict, usePhoneOwners, type PhoneOwner } from './phoneCheck';
import { PhoneTaken } from './PhoneTaken';
import { useCustomerNumbers, useMemberStatus } from './tags';

export interface PickedCustomer {
  id: string;
  name: string;
  /** The customer number (C-0042), when the pick came from the book. */
  number?: number | null;
  /** Her phone, when known (a package or membership needs one: H 28). */
  phone?: string | null;
  /** How often she came, when the pick came from the book. */
  visits?: number;
}

/**
 * Search the customer book, quick-add a new customer (name + phone), or leave as a guest. A stylist searches only
 * their own clients and adds no customers (a new client is a guest name); the accountant only types a guest name.
 */
export function CustomerPicker({
  value,
  onChange,
  guestName,
  onGuestName,
  guest = true,
}: {
  value: PickedCustomer | null;
  onChange: (customer: PickedCustomer | null) => void;
  guestName: string;
  onGuestName: (name: string) => void;
  /** False: no Guest Name (a basket of only packages or memberships needs a customer, Release 3.1 E). */
  guest?: boolean;
}) {
  const { t } = useTranslation();
  const { mode } = useThemeMode();
  const terms = useTerms();
  const { business, branch, role } = useWorkspace();
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const canBook = can(role, 'viewCustomers');
  const own = levelOf(role, 'viewCustomers') === 'own';
  const book = useCustomers(business.id, search, canBook && !own, branch.id);
  const mine = useMyClients(business.id, branch.id, search, own && search.trim().length > 0);
  const results = own ? mine : book;
  const shownRows = search.trim() ? (results.data ?? []).slice(0, 5) : [];
  const members = useMemberStatus(
    branch.id,
    shownRows.map((c) => c.id),
  );
  const flags = useCustomerFlags(branch.id, value ? [value.id] : shownRows.map((c) => c.id));
  // A stylist's own clients come without numbers; customer_numbers gives just those (part H item 27).
  const numbers = useCustomerNumbers(branch.id, own ? shownRows.map((c) => c.id) : []);
  const numberOf = (c: { id: string; number?: number | null }) =>
    own ? (numbers.get(c.id) ?? null) : (c.number ?? null);
  const save = useSaveCustomer(business.id);
  // H 28: a phone someone else already has asks first (pick them, or Save Anyway for a family phone).
  const owners = usePhoneOwners({ phone: newPhone });
  const [allowed, setAllowed] = useState<string | null>(null);
  const [asked, setAsked] = useState<{ key: string; owners: PhoneOwner[] } | null>(null);
  const [checking, setChecking] = useState(false);
  const taken =
    owners.key && owners.key !== allowed
      ? owners.owners.length
        ? owners.owners
        : asked?.key === owners.key
          ? asked.owners
          : []
      : [];

  const add = async (allowedKey: string | null) => {
    setChecking(true);
    try {
      const found = await owners.check();
      if (phoneVerdict(found, owners.key, allowedKey) === 'ask')
        return setAsked({ key: owners.key!, owners: found });
    } catch {
      // The question could not be asked (offline): saving says itself what is wrong.
    } finally {
      setChecking(false);
    }
    const phone = phoneToSave(newPhone, business.country_code);
    save.mutate(
      {
        name: newName.trim(),
        phone,
        preferences: null,
        notes: null,
        risk_flags: [],
        marketing_opt_in: false,
      },
      {
        onSuccess: (saved) => {
          onChange({ id: saved.id, name: newName.trim(), number: saved.number, phone });
          setAdding(false);
        },
      },
    );
  };

  if (value) {
    return (
      <View style={styles.row}>
        <Chip
          label={value.number ? `${value.name} · ${customerNo(value.number)}` : value.name}
          icon="user"
          selected
          onPress={() => onChange(null)}
          testID="picked-customer"
        />
        {flags.get(value.id)?.length ? (
          <View style={styles.badges}>
            <FlagBadges flags={flags.get(value.id)} />
          </View>
        ) : null}
        <Text variant="small" color="textSecondary">
          {t('customers.tapToChange')}
        </Text>
      </View>
    );
  }

  if (!canBook) {
    if (!guest) return null;
    return (
      <TextField
        label={t('queue.guestName')}
        value={guestName}
        onChangeText={onGuestName}
        testID="guest-name"
      />
    );
  }

  if (adding) {
    return (
      <View style={styles.stack}>
        <TextField
          label={t('customers.fields.name')}
          value={newName}
          onChangeText={setNewName}
          testID="new-customer-name"
        />
        <TextField
          label={t('customers.fields.phone')}
          value={newPhone}
          onChangeText={setNewPhone}
          keyboardType="phone-pad"
          error={phoneOk(newPhone, business.country_code) ? undefined : t('validation.phone')}
          testID="new-customer-phone"
        />
        <PhoneTaken
          owners={taken}
          onPick={(o) => {
            onChange({
              id: o.id,
              name: o.name,
              number: o.number,
              phone: phoneToSave(newPhone, business.country_code),
            });
            setAdding(false);
          }}
          onSaveAnyway={() => {
            setAllowed(owners.key);
            void add(owners.key);
          }}
          saving={save.isPending || checking}
        />
        <FormError error={save.error} />
        <View style={styles.row}>
          <Button
            label={t('common.cancel')}
            variant="ghost"
            size="md"
            onPress={() => setAdding(false)}
          />
          <Button
            label={terms.addCustomer}
            size="md"
            loading={save.isPending || checking}
            disabled={newName.trim().length < 1 || !phoneOk(newPhone, business.country_code)}
            onPress={() => void add(allowed)}
            testID="save-new-customer"
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      <SearchBar
        value={search}
        onChangeText={setSearch}
        placeholder={t('customers.search', { context: mode })}
        testID="customer-search"
      />
      {search.trim() ? (
        shownRows.map((c) => {
          const line = customerLine(
            { number: numberOf(c), phone: c.phone },
            t('customers.noPhone'),
            business.country_code,
            own,
          );
          const member = members.get(c.id);
          const marks = flags.get(c.id);
          return (
            <ListRow
              key={c.id}
              title={c.name}
              meta={line ? [line] : undefined}
              badges={
                member || marks ? (
                  <>
                    <MemberBadge status={member} />
                    <FlagBadges flags={marks} />
                  </>
                ) : undefined
              }
              onPress={() =>
                onChange({ id: c.id, name: c.name, number: numberOf(c), phone: c.phone, visits: c.visit_count })
              }
              chevron
              testID={`customer-result-${c.name}`}
            />
          );
        })
      ) : guest ? (
        <TextField
          label={t('queue.guestName')}
          value={guestName}
          onChangeText={onGuestName}
          testID="guest-name"
        />
      ) : null}
      {can(role, 'manageCustomers') ? (
        <Button
          label={t('customers.new')}
          icon="userPlus"
          variant="ghost"
          size="md"
          onPress={() => {
            setNewName(search.trim());
            setAdding(true);
          }}
          testID="add-customer-inline"
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing.md },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
});
