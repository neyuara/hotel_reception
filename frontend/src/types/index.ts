export interface RoleShort {
  id: number;
  name: string;
  description?: string | null;
}

export interface UserProfile {
  id: number;
  login: string;
  first_name: string;
  last_name: string;
  middle_name?: string | null;
  email?: string | null;
  phone?: string | null;
  role_id: number;
  role?: RoleShort | null;
  is_active: boolean;
  permissions: string[];
}

export interface Guest {
  id: number;
  first_name: string;
  last_name: string;
  middle_name?: string | null;
  phone?: string | null;
  email?: string | null;
  document_type?: string | null;
  document_number?: string | null;
  created_at: string;
}

export interface Room {
  id: number;
  room_number: string;
  room_type: string;
  capacity: number;
  status: 'Free' | 'Occupied' | 'Cleaning' | 'Maintenance' | string;
  current_guest?: string | null;
}

export interface Stay {
  id: number;
  guest_id: number;
  guest_name?: string | null;
  room_id: number;
  room_number?: string | null;
  check_in: string;
  check_out: string;
  actual_check_in?: string | null;
  actual_check_out?: string | null;
  diet_preferences?: string | null;
  allergies?: string | null;
  special_requests?: string | null;
  notes?: string | null;
  status: string;
}

export interface EmployeeSkill {
  id: number;
  employee_id: number;
  skill_id: number;
  skill_name?: string | null;
  proficiency_level: string;
}

export interface Employee {
  id: number;
  login: string;
  first_name: string;
  last_name: string;
  middle_name?: string | null;
  email?: string | null;
  phone?: string | null;
  role_id: number;
  role_name?: string | null;
  is_active: boolean;
  skills: EmployeeSkill[];
}

export interface Permission {
  id: number;
  name: string;
  description?: string | null;
}

export interface Role {
  id: number;
  name: string;
  description?: string | null;
  permissions: Permission[];
}

export interface Skill {
  id: number;
  name: string;
  description?: string | null;
}

export interface Shift {
  id: number;
  employee_id: number;
  employee_name?: string | null;
  start_at: string;
  end_at: string;
  status: string;
}

export interface ShiftSwap {
  id: number;
  requester_id: number;
  requester_name?: string | null;
  target_employee_id: number;
  target_employee_name?: string | null;
  proposed_shift_id: number;
  requested_shift_id?: number | null;
  mutual: boolean;
  status: string;
  created_at: string;
}

export interface TempAccess {
  id: number;
  employee_id: number;
  employee_name?: string | null;
  permission_id: number;
  permission_name?: string | null;
  reason: string;
  status: string;
  requested_at: string;
  expires_at: string;
}

export interface AuditLog {
  id: number;
  employee_id?: number | null;
  employee_name?: string | null;
  action: string;
  entity_type: string;
  entity_id?: number | null;
  old_data?: Record<string, unknown> | null;
  new_data?: Record<string, unknown> | null;
  ip_address?: string | null;
  created_at: string;
}

export interface IpEntry {
  id: number;
  ip_address: string;
  description?: string | null;
  is_active: boolean;
  created_at: string;
}
