'use client';

import { Avatar } from '@/components/ui/avatar';
import type { GroupMemberAvatar } from '@/lib/data/groups';

export interface MemberTagPickerProps {
  members: readonly GroupMemberAvatar[];
  selectedIds: readonly string[];
  onChange: (nextIds: string[]) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}

/**
 * Optional multi-select of group members' faces ("Quem vai gostar?") shown inside
 * both group indication flows (`/buscar?grupo=` and the album page sheet).
 */
export function MemberTagPicker({
  members,
  selectedIds,
  onChange,
  label,
  hint,
  disabled = false,
}: MemberTagPickerProps) {
  if (members.length === 0) {
    return null;
  }

  function toggleMember(memberId: string) {
    if (disabled) {
      return;
    }
    if (selectedIds.includes(memberId)) {
      onChange(selectedIds.filter((id) => id !== memberId));
    } else {
      onChange([...selectedIds, memberId]);
    }
  }

  return (
    <fieldset className="space-y-2" data-testid="member-tag-picker">
      <div className="space-y-0.5">
        <legend className="text-caption font-semibold text-papel">{label}</legend>
        {hint ? <p className="text-caption text-encarte">{hint}</p> : null}
      </div>

      <div className="flex flex-wrap gap-2">
        {members.map((member) => {
          const isSelected = selectedIds.includes(member.id);
          return (
            <button
              key={member.id}
              type="button"
              aria-pressed={isSelected}
              disabled={disabled}
              onClick={() => toggleMember(member.id)}
              data-testid={`member-tag-option-${member.id}`}
              className={[
                'inline-flex min-h-11 max-w-full cursor-pointer items-center gap-2 rounded-pill border py-1.5 pl-1.5 pr-3 text-caption transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                isSelected
                  ? 'border-contraponto bg-contraponto/15 font-semibold text-papel'
                  : 'border-borda-controle bg-vinil text-encarte hover:border-encarte hover:text-papel',
              ].join(' ')}
            >
              <Avatar
                name={member.displayName}
                src={member.avatarUrl}
                color={member.avatarColor}
                size="sm"
                decorative
              />
              <span className="truncate">{member.displayName}</span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
