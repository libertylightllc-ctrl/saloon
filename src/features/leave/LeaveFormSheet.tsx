/**
 * Request Leave (the person, from their own login) or Add Leave (the owner or a manager, approved at once): the type,
 * first and last day, a full or half day, the pay (Add Leave only; the type's pay otherwise) and a note.
 */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useWorkspace } from '@/features/auth/session';
import { branchToday } from '@/lib/branchDay';
import type { BusinessDate } from '@/lib/dates';
import { BottomSheet, Button, DateField, FormError, Text, TextField, useToast } from '@/ui';

import { LEAVE_PAYS, useAddLeave, useBranchPeople, useLeaveTypes, useRequestLeave, type LeaveHalf, type LeavePay, type LeaveType } from './api';
import { useLeaveWords } from './labels';
import { Choice, Field } from './parts';

type Length = 'day' | LeaveHalf;
export interface BookingsTarget {
  id: string;
  name: string;
}

export function LeaveFormSheet({
  mode,
  open,
  onClose,
  employee,
  onBookings,
}: {
  mode: 'request' | 'add';
  open: boolean;
  onClose: () => void;
  /** Add Leave from a person's page: that person. */
  employee?: { id: string; full_name: string };
  /** After Add Leave: the person's bookings on those days, to move. */
  onBookings?: (target: BookingsTarget) => void;
}) {
  const { t } = useTranslation();
  return (
    <BottomSheet open={open} onClose={onClose} title={t(mode === 'add' ? 'leave.add' : 'leave.request')}>
      {open ? <LeaveForm mode={mode} employee={employee} onDone={onClose} onBookings={onBookings} /> : null}
    </BottomSheet>
  );
}

function LeaveForm({
  mode,
  employee,
  onDone,
  onBookings,
}: {
  mode: 'request' | 'add';
  employee?: { id: string; full_name: string };
  onDone: () => void;
  onBookings?: (target: BookingsTarget) => void;
}) {
  const { t } = useTranslation();
  const toast = useToast();
  const words = useLeaveWords();
  const { business, branch, member, role } = useWorkspace();
  const types = useLeaveTypes(business.id);
  const offered = (types.data ?? []).filter((x) => x.active);
  // A manager adds leave for others, never for themselves (their own goes to the owner as a request).
  const people = useBranchPeople(branch.id, mode === 'add' && !employee);
  const choosable = (people.data ?? []).filter((p) => role === 'owner' || p.member_id !== member.id);
  const today = branchToday(business.timezone);
  const [personId, setPersonId] = useState<string | null>(employee?.id ?? null);
  const [typeId, setTypeId] = useState<string | null>(null);
  const [from, setFrom] = useState<BusinessDate | ''>(today);
  const [to, setTo] = useState<BusinessDate | ''>(today);
  const [length, setLength] = useState<Length>('day');
  const [pay, setPay] = useState<LeavePay | null>(null);
  const [note, setNote] = useState('');
  const request = useRequestLeave(business.id, branch.id);
  const add = useAddLeave(business.id, branch.id);
  const saving = request.isPending || add.isPending;

  const type: LeaveType | undefined = offered.find((x) => x.id === typeId) ?? offered[0];
  const oneDay = from !== '' && (to === '' || to === from);
  const half = oneDay && length !== 'day' ? length : null;
  const last = half ? from : to;
  const person = employee ?? choosable.find((p) => p.id === personId);
  const ready = Boolean(type) && from !== '' && last !== '' && last >= from && (mode === 'request' || Boolean(person)) && !saving;

  const submit = () => {
    if (!type || from === '' || last === '') return;
    const input = { leave_type_id: type.id, start_date: from, end_date: last, half, note: note.trim() || null };
    if (mode === 'request') {
      request.mutate(input, {
        onSuccess: () => {
          toast(t('leave.toast.requested'));
          onDone();
        },
      });
      return;
    }
    if (!person) return;
    add.mutate(
      { ...input, employee_id: person.id, pay: pay ?? type.pay },
      {
        onSuccess: (res) => {
          toast(t('leave.toast.added', { name: person.full_name }));
          onDone();
          if (res.bookings.length > 0) onBookings?.({ id: res.id, name: person.full_name });
        },
      },
    );
  };

  return (
    <>
      {mode === 'add' && !employee ? (
        <Field label={t('leave.fields.person')}>
          <Choice
            options={choosable.map((p) => ({ key: p.id, label: p.full_name }))}
            value={personId ?? ''}
            onChange={setPersonId}
            testID="leave-person"
          />
        </Field>
      ) : null}
      <Field label={t('leave.fields.type')}>
        <Choice
          options={offered.map((x) => ({ key: x.id, label: words.typeName(x) }))}
          value={type?.id ?? ''}
          onChange={(id) => {
            setTypeId(id);
            setPay(null);
          }}
          testID="leave-type"
        />
      </Field>
      <DateField
        label={t('leave.fields.from')}
        value={from}
        onChange={(d) => {
          setFrom(d);
          if (d !== '' && (to === '' || to < d)) setTo(d);
        }}
        testID="leave-from"
      />
      {oneDay ? (
        <Field label={t('leave.fields.length')} hint={length !== 'day' ? t('leave.halfHint') : undefined}>
          <Choice
            options={(['day', 'morning', 'afternoon'] as const).map((key) => ({ key, label: t(`leave.half.${key}`) }))}
            value={length}
            onChange={setLength}
            testID="leave-length"
          />
        </Field>
      ) : null}
      {!half ? <DateField label={t('leave.fields.to')} value={to} min={from || undefined} onChange={setTo} testID="leave-to" /> : null}
      {mode === 'add' && type ? (
        <Field label={t('leave.fields.pay')} hint={t('leave.payHint')}>
          <Choice options={LEAVE_PAYS.map((key) => ({ key, label: words.pay(key) }))} value={pay ?? type.pay} onChange={setPay} testID="leave-pay" />
        </Field>
      ) : null}
      {mode === 'request' && type ? (
        <Field label={t('leave.fields.pay')}>
          <Text color="textSecondary" testID="leave-type-pay">
            {words.pay(type.pay)}
          </Text>
        </Field>
      ) : null}
      <TextField label={t('leave.fields.note')} hint={t(mode === 'add' ? 'leave.fields.addNoteHint' : 'leave.fields.noteHint')} value={note} onChangeText={setNote} maxLength={300} multiline testID="leave-note" />
      <FormError error={request.error ?? add.error} />
      <Button
        label={t(mode === 'add' ? 'leave.add' : 'leave.request')}
        onPress={submit}
        disabled={!ready}
        loading={saving}
        testID="leave-submit"
      />
    </>
  );
}
