/**
 * Synthetic demo dataset for a single-tenant CRM.
 * Every name, phone, email, and bank value is fictional. Nothing here is PII.
 *
 * Password for every seeded staff and client account: Demo@12345
 *
 * From the repo root, with DATABASE_URL pointing at the tenant MySQL database:
 *   pnpm --filter @etaxwala/api db:seed:synthetic
 *
 * Re-running deletes only rows this script owns (emails @demo.crm.local,
 * source = 'SYNTHETIC', and ids in the 880000 range) and inserts them again.
 */
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import { documentRecord } from '../src/hrms/hrms-core.js';

dotenv.config();

const prisma = new PrismaClient();
const PASSWORD = 'Demo@12345';

const STAFF = [
  {
    id: 8801,
    name: 'Asha Kulkarni',
    email: 'admin@demo.crm.local',
    role: 1,
    userType: 1,
    title: 'Workspace admin',
  },
  {
    id: 8802,
    name: 'Nitin Rao',
    email: 'ops.manager@demo.crm.local',
    role: 3,
    userType: 3,
    title: 'Operations manager',
  },
  {
    id: 8803,
    name: 'Meera Iyer',
    email: 'sales.agent@demo.crm.local',
    role: 7,
    userType: 6,
    title: 'Sales executive',
  },
  {
    id: 8804,
    name: 'Farhan Qureshi',
    email: 'hr.lead@demo.crm.local',
    role: 14,
    userType: 14,
    title: 'People lead',
  },
  {
    id: 8805,
    name: 'Leela Menon',
    email: 'marketing.lead@demo.crm.local',
    role: 5,
    userType: 11,
    title: 'Marketing lead',
  },
  {
    id: 8806,
    name: 'Kavya Shah',
    email: 'accounts.officer@demo.crm.local',
    role: 2,
    userType: 2,
    title: 'Accounts officer',
  },
  {
    id: 8807,
    name: 'Rohit Sen',
    email: 'website.manager@demo.crm.local',
    role: 15,
    userType: 15,
    title: 'Website manager',
  },
  {
    id: 8808,
    name: 'Anil Desai',
    email: 'employee@demo.crm.local',
    role: 8,
    userType: 7,
    title: 'Operations employee',
  },
];

const LEADS = [
  [
    'Kabir Seth',
    'kabir.seth@client.demo.crm.local',
    '9000001001',
    'Private limited registration',
    'Maharashtra',
    'Pune',
    0,
  ],
  [
    'Ananya Deshmukh',
    'ananya.deshmukh@client.demo.crm.local',
    '9000001002',
    'GST registration',
    'Maharashtra',
    'Nashik',
    1,
  ],
  [
    'Rohan Pillai',
    'rohan.pillai@client.demo.crm.local',
    '9000001003',
    'Trademark search',
    'Karnataka',
    'Bengaluru',
    2,
  ],
  [
    'Sana Kapoor',
    'sana.kapoor@client.demo.crm.local',
    '9000001004',
    'LLP incorporation',
    'Delhi',
    'New Delhi',
    0,
  ],
  [
    'Vikram Bedi',
    'vikram.bedi@client.demo.crm.local',
    '9000001005',
    'FSSAI license',
    'Gujarat',
    'Ahmedabad',
    3,
  ],
  [
    'Ishita Rao',
    'ishita.rao@client.demo.crm.local',
    '9000001006',
    'Annual ROC filing',
    'Tamil Nadu',
    'Chennai',
    1,
  ],
  [
    'Dev Sharma',
    'dev.sharma@client.demo.crm.local',
    '9000001007',
    'ITR for a proprietorship',
    'Rajasthan',
    'Jaipur',
    0,
  ],
  [
    'Tara Banerjee',
    'tara.banerjee@client.demo.crm.local',
    '9000001008',
    'GST return retainer',
    'West Bengal',
    'Kolkata',
    4,
  ],
];

async function step(label: string, fn: () => Promise<void>) {
  try {
    await fn();
    console.log(`ok  ${label}`);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.log(`skip ${label}: ${message.split('\n').filter(Boolean).slice(0, 3).join(' | ')}`);
  }
}

async function main() {
  if (!process.env.DATABASE_URL) {
    throw new Error('Set DATABASE_URL to the new tenant database before seeding.');
  }
  const hash = await bcrypt.hash(PASSWORD, 10);

  await step('staff_users', async () => {
    await prisma.$executeRawUnsafe(
      `DELETE FROM staff_users WHERE email LIKE '%@demo.crm.local' OR id BETWEEN 8801 AND 8808`
    );
    for (const person of STAFF) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO staff_users
          (id, name, email, password_hash, phone, role_id, position, department, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Demo', 1, NOW(3), NOW(3))`,
        person.id,
        person.name,
        person.email,
        hash,
        '9000000000',
        person.role,
        person.title
      );
    }
  });

  await step('users', async () => {
    await prisma.$executeRawUnsafe(`DELETE FROM users WHERE email LIKE '%@demo.crm.local'`);
    for (const person of STAFF) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO users
          (id, username, email, contact, user_type, password, status, added_by, user_token, company_id, is_online, user_date, updated_at, created_at)
         VALUES (?, ?, ?, '9000000000', ?, ?, 1, 8801, '', 'TENANT', 0, NOW(), NOW(), NOW())`,
        person.id,
        person.name,
        person.email,
        person.userType,
        hash
      );
    }
  });

  // The login reads the `users` row first and maps user_type to a legacy role. The People lead
  // has no legacy code and the manager codes differ, so pin each demo person to the intended RBAC role.
  await step('rbac roles for demo people', async () => {
    await prisma.$executeRawUnsafe(
      `DELETE FROM rbac_user_access WHERE user_source = 'users' AND user_id BETWEEN 8801 AND 8808`
    );
    for (const person of STAFF) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO rbac_user_access (user_source, user_id, role_id, updated_by) VALUES ('users', ?, ?, 8801)`,
        person.id,
        person.role
      );
    }
  });

  await step('categories and services', async () => {
    await prisma
      .$executeRawUnsafe(
        `INSERT INTO categories (category_id, category_name)
       SELECT 8801, 'Synthetic registrations' FROM DUAL
       WHERE NOT EXISTS (SELECT 1 FROM categories WHERE category_id = 8801)`
      )
      .catch(async () => {
        await prisma.$executeRawUnsafe(
          `INSERT INTO categories (category_id, company_id, category_name, added_by, date)
         VALUES (8801, 'TENANT', 'Synthetic registrations', 8801, NOW())`
        );
      });
    await prisma.$executeRawUnsafe(`DELETE FROM services WHERE service_id BETWEEN 8801 AND 8803`);
    const services = [
      [8801, 'Private limited registration', 14999],
      [8802, 'GST registration', 4999],
      [8803, 'Annual compliance retainer', 24000],
    ];
    for (const [id, name, price] of services) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO services
          (service_id, company_id, category_id, service_name, service_price, partner_percentage, description, added_by, date)
         VALUES (?, 'TENANT', 8801, ?, ?, 0, 'Synthetic catalogue item', 8801, NOW())`,
        id,
        name,
        price
      );
    }
  });

  await step('leads', async () => {
    await prisma.$executeRawUnsafe(
      `DELETE FROM leads WHERE source = 'SYNTHETIC' OR id BETWEEN 880011 AND 880018`
    );
    let id = 880011;
    for (const [name, email, phone, service, state, city, type] of LEADS) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO leads
          (id, name, email, contact, service, state, city, lead_note, added_by, is_assign, lead_type, is_customer, is_payment, company_id, source, date, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, '[synthetic] demo lead', 8803, ?, ?, 0, 0, 'TENANT', 'Main', CURDATE(), NOW(), NOW())`,
        id,
        name,
        email,
        phone,
        service,
        state,
        city,
        id <= 880014 ? 1 : 0,
        type
      );
      id += 1;
    }
  });

  await step('lead assignment and calls', async () => {
    await prisma.$executeRawUnsafe(
      `DELETE FROM lead_assign WHERE lead_id BETWEEN 880011 AND 880014`
    );
    for (const leadId of [880011, 880012, 880013, 880014]) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO lead_assign (id, lead_id, assign_to, lead_status, lead_type, assign_date, lead_source)
         VALUES (?, ?, 8803, 1, 0, NOW(), 'SYNTHETIC')`,
        leadId,
        leadId
      );
    }
    await prisma.$executeRawUnsafe(
      `DELETE FROM call_history WHERE lead_id BETWEEN 880011 AND 880014`
    );
    const calls = [
      [880011, 'outgoing', 186],
      [880011, 'incoming', 94],
      [880012, 'outgoing_missed', 0],
      [880013, 'incoming', 240],
    ];
    for (const [leadId, type, duration] of calls) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO call_history
          (lead_id, user_id, contact, lead_source, name, call_type, duration, call_timestamp, call_date, created_at, updated_at)
         VALUES (?, 8803, '9000001001', 'SYNTHETIC', 'Synthetic caller', ?, ?, NOW(), CURDATE(), NOW(), NOW())`,
        leadId,
        type,
        duration
      );
    }
  });

  await step('customers, orders, emi', async () => {
    await prisma.$executeRawUnsafe(
      `DELETE FROM customer_emi WHERE customer_id BETWEEN 880021 AND 880023`
    );
    await prisma.$executeRawUnsafe(`DELETE FROM orders WHERE id BETWEEN 880031 AND 880033`);
    await prisma.$executeRawUnsafe(`DELETE FROM customers WHERE id BETWEEN 880021 AND 880023`);
    const clients = [
      [
        880021,
        880015,
        'Ishita Rao',
        'River & Co',
        'ishita.rao@client.demo.crm.local',
        '9000001006',
        24000,
      ],
      [
        880022,
        880016,
        'Dev Sharma',
        'Dev Traders',
        'dev.sharma@client.demo.crm.local',
        '9000001007',
        4999,
      ],
      [
        880023,
        880018,
        'Tara Banerjee',
        'Tara Studio',
        'tara.banerjee@client.demo.crm.local',
        '9000001008',
        14999,
      ],
    ];
    for (const [id, leadId, name, business, email, phone, price] of clients) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO customers
          (id, lead_id, name, business, email, contact, password, service, service_price, state, city, added_by, company_id, is_payment, is_active, is_approve, is_partner, customer_token, date)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Synthetic service', ?, 'Maharashtra', 'Pune', 8802, 'TENANT', 1, 1, 1, 0, ?, NOW())`,
        id,
        leadId,
        name,
        business,
        email,
        phone,
        hash,
        price,
        `synthetic-${id}`
      );
    }
    let orderId = 880031;
    for (const [custId, , , business, , , price] of clients) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO orders (id, customer_id, package_id, company_name, total_amount, payment_status, order_date)
         VALUES (?, ?, '8801', ?, ?, 1, NOW())`,
        orderId,
        String(custId),
        business,
        price
      );
      await prisma.$executeRawUnsafe(
        `INSERT INTO customer_emi
          (emi_id, customer_id, order_id, emi_type, emi_total_amount, emi_paid_amount, emi_unpaid_amount, emi_due_date, emi_comment, date)
         VALUES (?, ?, ?, 1, ?, ?, ?, DATE_ADD(CURDATE(), INTERVAL 15 DAY), '[synthetic] installment', NOW())`,
        orderId,
        custId,
        orderId,
        price,
        Math.round(Number(price) / 2),
        Math.round(Number(price) / 2)
      );
      orderId += 1;
    }
  });

  await step('quotations', async () => {
    await prisma.$executeRawUnsafe(
      `DELETE FROM sales WHERE quotation_id BETWEEN 880041 AND 880042`
    );
    await prisma.$executeRawUnsafe(`DELETE FROM quotations WHERE id BETWEEN 880041 AND 880042`);
    await prisma.$executeRawUnsafe(
      `INSERT INTO quotations (id, lead_id, created_by, note, created_at, updated_at)
       VALUES (880041, 880011, 'Meera Iyer', '[synthetic] private limited quote', NOW(), NOW()),
              (880042, 880012, 'Meera Iyer', '[synthetic] GST quote', NOW(), NOW())`
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO sales (quotation_id, service_id, qty, price, dis, amount, service_name, created_at, updated_at)
       VALUES (880041, 8801, 1, 14999, 0, 14999, 'Private limited registration', NOW(6), NOW(6)),
              (880042, 8802, 1, 4999, 0, 4999, 'GST registration', NOW(6), NOW(6))`
    );
  });

  await step('operation tasks', async () => {
    await prisma.$executeRawUnsafe(
      `DELETE FROM operation_tasks WHERE task_id BETWEEN 880051 AND 880053`
    );
    const tasks = [
      [880051, 880021, 'Collect director KYC'],
      [880052, 880022, 'File GST registration'],
      [880053, 880023, 'Share the engagement letter'],
    ];
    for (const [id, cust, name] of tasks) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO operation_tasks
          (task_id, cust_id, service_id, task_name, original_task_status, is_assign, is_return, added_by, is_payment, assign_date, updated_at, created_at)
         VALUES (?, ?, 8801, ?, 1, 1, 0, 8802, 1, NOW(), NOW(), NOW())`,
        id,
        cust,
        name
      );
    }
  });

  await step('HRMS attendance, leave, holiday', async () => {
    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_attendance_records WHERE user_source = 'staff_users' AND user_id BETWEEN 8801 AND 8808`
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_leave_requests WHERE user_source = 'staff_users' AND user_id = 8803`
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_holidays WHERE title = 'Synthetic foundation day'`
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM staff_profiles WHERE user_source = 'staff_users' AND user_id BETWEEN 8801 AND 8808`
    );
    for (const person of STAFF) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO staff_profiles
          (user_source, user_id, employee_code, designation, department, employment_type, shift_start, shift_end, joining_date)
         VALUES ('staff_users', ?, ?, ?, 'Demo', 'full_time', '09:30:00', '18:30:00', '2024-04-01')`,
        person.id,
        `NS-${person.id}`,
        person.title
      );
      await prisma.$executeRawUnsafe(
        `INSERT INTO hr_attendance_records
          (user_source, user_id, attendance_date, status, check_in_time, check_out_time, source, marked_by_name)
         VALUES ('staff_users', ?, CURDATE(), 'present', '09:36:00', '18:05:00', 'hr_manual', 'Farhan Qureshi')`,
        person.id
      );
    }
    await prisma.$executeRawUnsafe(
      `INSERT INTO hr_leave_requests
        (user_source, user_id, user_name, leave_type, from_date, to_date, total_days, reason, status)
       VALUES ('staff_users', 8803, 'Meera Iyer', 'CL', DATE_ADD(CURDATE(), INTERVAL 7 DAY), DATE_ADD(CURDATE(), INTERVAL 7 DAY), 1.0, '[synthetic] family function', 'pending')`
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO hr_holidays (holiday_date, title, holiday_type, description, is_active)
         VALUES ('2027-01-26', 'Synthetic foundation day', 'company', 'Demo holiday. Not a real observance.', 1)`
    );
  });

  await step('HRMS shifts, geofence, balances, documents', async () => {
    const istToday = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
    const addDays = (iso: string, n: number) => {
      const d = new Date(iso + 'T00:00:00Z');
      d.setUTCDate(d.getUTCDate() + n);
      return d.toISOString().slice(0, 10);
    };
    const weekday = (iso: string) => new Date(iso + 'T00:00:00Z').getUTCDay();
    const pastWeekday = (back: number) => {
      let d = istToday;
      let found = 0;
      while (found < back) {
        d = addDays(d, -1);
        if (weekday(d) !== 0) found += 1;
      }
      return d;
    };
    const lateDay = pastWeekday(3);
    const absentDay = pastWeekday(5);
    const leaveDay = pastWeekday(8);
    const halfDay = pastWeekday(2);
    const holidayDay = pastWeekday(10);

    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_punch_events WHERE user_source = 'staff_users' AND user_id BETWEEN 8801 AND 8808`
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_notifications WHERE user_source = 'staff_users' AND user_id BETWEEN 8801 AND 8808`
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_employee_documents WHERE user_source = 'staff_users' AND user_id BETWEEN 8801 AND 8808`
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_leave_balances WHERE user_source = 'staff_users' AND user_id BETWEEN 8801 AND 8808`
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_shift_assignments WHERE user_source = 'staff_users' AND user_id BETWEEN 8801 AND 8808`
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_branch_assignments WHERE user_source = 'staff_users' AND user_id BETWEEN 8801 AND 8808`
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_shifts WHERE name IN ('General day', 'Early desk', 'Flex afternoon')`
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_branches WHERE name IN ('Pune Demo Office', 'Nashik Demo Desk')`
    );
    await prisma.$executeRawUnsafe(`DELETE FROM hr_holidays WHERE title = 'Synthetic staff day'`);
    await prisma.$executeRawUnsafe(
      `DELETE FROM hr_attendance_records WHERE user_source = 'staff_users' AND user_id BETWEEN 8801 AND 8808`
    );

    await prisma.$executeRawUnsafe(
      `INSERT INTO hr_branches (name, address, latitude, longitude, radius_meters, geofence_mode)
       VALUES ('Pune Demo Office', '12 Demo Lane, Pune', 18.5204300, 73.8567400, 200, 'block'),
              ('Nashik Demo Desk', '4 Demo Road, Nashik', 19.9974500, 73.7898000, 300, 'flag')`
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO hr_shifts (name, start_time, end_time, grace_minutes)
       VALUES ('General day', '09:30:00', '18:30:00', 30),
              ('Early desk', '08:30:00', '17:30:00', 15),
              ('Flex afternoon', '10:00:00', '19:00:00', 30)`
    );
    const branches = await prisma.$queryRawUnsafe<{ id: number; name: string }[]>(
      `SELECT id, name FROM hr_branches WHERE name IN ('Pune Demo Office', 'Nashik Demo Desk')`
    );
    const shifts = await prisma.$queryRawUnsafe<{ id: number; name: string }[]>(
      `SELECT id, name FROM hr_shifts WHERE name IN ('General day', 'Early desk', 'Flex afternoon')`
    );
    const branchId = (name: string) => Number(branches.find((b) => b.name === name)?.id || 0);
    const shiftId = (name: string) => Number(shifts.find((s) => s.name === name)?.id || 0);
    const assignments: [number, string, string][] = [
      [8801, 'Pune Demo Office', 'General day'],
      [8802, 'Nashik Demo Desk', 'Flex afternoon'],
      [8803, 'Pune Demo Office', 'General day'],
      [8804, 'Pune Demo Office', 'Early desk'],
      [8805, 'Pune Demo Office', 'General day'],
    ];
    for (const [userId, branch, shift] of assignments) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO hr_branch_assignments (user_source, user_id, branch_id) VALUES ('staff_users', ?, ?)`,
        userId,
        branchId(branch)
      );
      await prisma.$executeRawUnsafe(
        `INSERT INTO hr_shift_assignments (user_source, user_id, shift_id) VALUES ('staff_users', ?, ?)`,
        userId,
        shiftId(shift)
      );
    }
    await prisma.$executeRawUnsafe(
      `UPDATE staff_profiles SET shift_start = '08:30:00', shift_end = '17:30:00', late_grace_minutes = 15, shift_locked = 1
        WHERE user_source = 'staff_users' AND user_id = 8804`
    );
    await prisma.$executeRawUnsafe(
      `UPDATE staff_profiles SET shift_start = '10:00:00', shift_end = '19:00:00', late_grace_minutes = 30, shift_locked = 1
        WHERE user_source = 'staff_users' AND user_id = 8802`
    );
    await prisma.$executeRawUnsafe(
      `UPDATE hr_attendance_records SET check_out_time = NULL, status = 'present', late_minutes = 0
        WHERE user_source = 'staff_users' AND user_id = 8805 AND attendance_date = CURDATE()`
    );

    const monthStart = istToday.slice(0, 8) + '01';
    for (let d = monthStart; d < istToday; d = addDays(d, 1)) {
      const wd = weekday(d);
      for (const person of STAFF) {
        let status = 'present';
        let cin: string | null = '09:32:00';
        let cout: string | null = '18:10:00';
        let late: number | null = 0;
        let leaveType: string | null = null;
        if (d === holidayDay) {
          status = 'holiday';
          cin = null;
          cout = null;
          late = null;
        } else if (wd === 0) {
          status = 'week_off';
          cin = null;
          cout = null;
          late = null;
        } else if (person.id === 8803 && d === lateDay) {
          status = 'late';
          cin = '10:12:00';
          late = 42;
        } else if (person.id === 8803 && d === absentDay) {
          status = 'absent';
          cin = null;
          cout = null;
          late = null;
        } else if (person.id === 8803 && d === leaveDay) {
          status = 'leave';
          cin = null;
          cout = null;
          late = null;
          leaveType = 'CL';
        } else if (person.id === 8802 && d === halfDay) {
          status = 'half_day';
          cout = '13:30:00';
        } else if (person.id === 8804) {
          cin = '08:28:00';
          cout = '17:35:00';
        } else if (person.id === 8802) {
          cin = '10:05:00';
          cout = '19:02:00';
        }
        await prisma.$executeRawUnsafe(
          `INSERT INTO hr_attendance_records
             (user_source, user_id, attendance_date, status, leave_type, check_in_time, check_out_time, late_minutes, source, marked_by_name)
           VALUES ('staff_users', ?, ?, ?, ?, ?, ?, ?, 'system', 'Farhan Qureshi')`,
          person.id,
          d,
          status,
          leaveType,
          cin,
          cout,
          late
        );
      }
    }

    await prisma.$executeRawUnsafe(
      `INSERT INTO hr_holidays (holiday_date, title, holiday_type, description, is_active)
       VALUES (?, 'Synthetic staff day', 'company', 'Demo holiday for the attendance calendar.', 1)`,
      holidayDay
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO hr_leave_requests
         (user_source, user_id, user_name, leave_type, from_date, to_date, total_days, reason, status, reviewed_by_name)
       VALUES ('staff_users', 8803, 'Meera Iyer', 'CL', ?, ?, 1.0, '[synthetic] approved casual day', 'approved', 'Farhan Qureshi')`,
      leaveDay,
      leaveDay
    );
    const year = Number(istToday.slice(0, 4));
    for (const person of STAFF) {
      await prisma.$executeRawUnsafe(
        `INSERT INTO hr_leave_balances (user_source, user_id, leave_type, year, allocated, used_days)
         VALUES ('staff_users', ?, 'CL', ?, 12, ?),
                ('staff_users', ?, 'SL', ?, 8, 0),
                ('staff_users', ?, 'EL', ?, 15, 0)`,
        person.id,
        year,
        person.id === 8803 ? 1 : 0,
        person.id,
        year,
        person.id,
        year
      );
    }

    const aadhaar = documentRecord(
      '999900001234',
      process.env.HRMS_DOCUMENT_PEPPER || 'hrms-document-v1'
    );
    const pan = documentRecord(
      'SYNTH0001Q',
      process.env.HRMS_DOCUMENT_PEPPER || 'hrms-document-v1'
    );
    const offer = documentRecord(
      'NSOFFER8804',
      process.env.HRMS_DOCUMENT_PEPPER || 'hrms-document-v1'
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO hr_employee_documents
         (user_source, user_id, doc_type, label, masked_number, number_last4, number_hash, status, reviewed_by_name)
       VALUES ('staff_users', 8803, 'aadhaar', 'Aadhaar', ?, ?, ?, 'VERIFIED', 'Farhan Qureshi'),
              ('staff_users', 8803, 'pan', 'PAN', ?, ?, ?, 'PENDING', NULL),
              ('staff_users', 8804, 'offer_letter', 'Offer letter', ?, ?, ?, 'VERIFIED', 'Asha Kulkarni')`,
      aadhaar.masked,
      aadhaar.last4,
      aadhaar.hash,
      pan.masked,
      pan.last4,
      pan.hash,
      offer.masked,
      offer.last4,
      offer.hash
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO hr_notifications (user_source, user_id, kind, title, body, ref_key)
       VALUES ('staff_users', 8803, 'document_review', 'Document waiting', 'Your PAN is still pending verification.', 'seed-pan-8803'),
              ('staff_users', 8805, 'missed_punch', 'Open session', 'You are punched in. Remember to punch out.', 'seed-open-8805')`
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO hr_punch_events
         (user_source, user_id, punch_date, action, latitude, longitude, address, address_source, geofence_status, distance_meters, branch_id, late_minutes, created_at)
       VALUES ('staff_users', 8805, CURDATE(), 'in', 18.5204300, 73.8567400, '12 Demo Lane, Pune', 'coordinates', 'inside', 0, ?, 0, UTC_TIMESTAMP(3)),
              ('staff_users', 8803, CURDATE(), 'in', 18.5205000, 73.8568000, '12 Demo Lane, Pune', 'coordinates', 'inside', 12, ?, 6, UTC_TIMESTAMP(3)),
              ('staff_users', 8803, CURDATE(), 'out', 18.5204800, 73.8567000, '12 Demo Lane, Pune', 'coordinates', 'inside', 8, ?, NULL, UTC_TIMESTAMP(3))`,
      branchId('Pune Demo Office'),
      branchId('Pune Demo Office'),
      branchId('Pune Demo Office')
    );
  });

  await step('careers', async () => {
    await prisma.$executeRawUnsafe(
      `DELETE FROM job_applications WHERE email LIKE '%@candidate.demo.crm.local'`
    );
    await prisma.$executeRawUnsafe(`DELETE FROM jobs WHERE title LIKE 'Synthetic %'`);
    await prisma.$executeRawUnsafe(
      `INSERT INTO jobs (title, location, type, description, responsibilities, qualifications, department, experience, posted_date)
       VALUES ('Synthetic advisor', 'Pune / hybrid', 'Full-Time', 'Demo opening for the careers page.', 'Talk to synthetic clients.', 'Two years of advisory work.', 'Client delivery', '2-4 years', '2026-11-01')`
    );
    const job = await prisma.$queryRawUnsafe<any[]>(
      `SELECT id FROM jobs WHERE title = 'Synthetic advisor' ORDER BY id DESC LIMIT 1`
    );
    const jobId = Number(job[0]?.id || 0) || null;
    await prisma.$executeRawUnsafe(
      `INSERT INTO job_applications
        (job_id, first_name, last_name, email, phone, role_applied, department, experience_years, status, source)
       VALUES (?, 'Neel', 'Joshi', 'neel.joshi@candidate.demo.crm.local', '9000002001', 'Synthetic advisor', 'Client delivery', '3', 'APPLIED', 'SYNTHETIC')`,
      jobId
    );
  });

  await step('activity log and recycle bin', async () => {
    await prisma.$executeRawUnsafe(`DELETE FROM audit_logs WHERE summary LIKE '[synthetic]%'`);
    await prisma.$executeRawUnsafe(
      `INSERT INTO audit_logs
        (actor_id, actor_email, actor_role, actor_name, action, resource, module, summary, status_code, method, path, created_at)
       VALUES (8801, 'admin@demo.crm.local', 'super_admin', 'Asha Kulkarni', 'login', 'auth', 'Auth', '[synthetic] signed in', 200, 'POST', '/v1/auth/staff/login', NOW(6))`
    );
    await prisma.$executeRawUnsafe(`DELETE FROM recycle_bin_items WHERE entity_id = '880099'`);
    await prisma.$executeRawUnsafe(
      `INSERT INTO recycle_bin_items
        (entity_type, entity_id, title, subtitle, mode, payload_snapshot, deleted_by, deleted_by_name, deleted_by_source, delete_reason, status)
       VALUES ('lead', '880099', 'Synthetic discarded lead', '9000001999', 'archive', '{"name":"Discarded Demo"}', 8801, 'Asha Kulkarni', 'staff_users', '[synthetic] duplicate', 'in_bin')`
    );
  });

  await step('desktrack sample', async () => {
    await prisma.$executeRawUnsafe(`DELETE FROM system_logs WHERE id = 880061`);
    await prisma.$executeRawUnsafe(
      `INSERT INTO system_logs (id, user_id, event_type, event_time, created_at, updated_at)
       VALUES (880061, 8802, 'login', NOW(), NOW(), NOW())`
    );
  });

  await step('tenant brand', async () => {
    await prisma.$executeRawUnsafe(
      `INSERT INTO tenant_settings
        (id, company_name, legal_name, tagline, primary_color, accent_color, support_email, support_phone,
         address, city, state_name, gstin, app_url, quote_prefix, working_hours, upi_primary)
       VALUES (1, 'Northstar Advisory', 'Northstar Advisory Demo Pvt Ltd', 'Calm client delivery',
               '#1E3A8A', '#06B6D4', 'support@northstar-demo.local', '1800-000-0000',
               '12 Demo Lane', 'Pune', 'Maharashtra', '27AAAAA0000A1Z5', 'http://localhost:5173', 'NS',
               '9:30 AM – 6:30 PM IST, Monday to Saturday', 'northstar.demo@upi')
       ON DUPLICATE KEY UPDATE company_name = VALUES(company_name), legal_name = VALUES(legal_name),
         support_email = VALUES(support_email), quote_prefix = VALUES(quote_prefix)`
    );
  });

  await step('disbursements, exit dates, rbac overrides, import samples', async () => {
    await prisma.$executeRawUnsafe(
      `DELETE FROM disbursement_requests WHERE request_code LIKE 'SYN-%'`
    );
    await prisma.$executeRawUnsafe(
      `DELETE FROM disbursement_topups WHERE reference_no = 'SYN-TOPUP'`
    );
    await prisma.$executeRawUnsafe(`DELETE FROM disbursement_wallets WHERE officer_id = 8806`);
    await prisma.$executeRawUnsafe(
      `INSERT INTO disbursement_wallets (officer_id, balance, total_funded, total_disbursed, is_active)
       VALUES (8806, 25000, 30000, 5000, 1)`
    );
    const wallet = await prisma.$queryRawUnsafe<any[]>(
      `SELECT id FROM disbursement_wallets WHERE officer_id = 8806 LIMIT 1`
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO disbursement_topups (wallet_id, officer_id, admin_id, amount, payment_mode, reference_no, notes)
       VALUES (?, 8806, 8801, 30000, 'BANK_TRANSFER', 'SYN-TOPUP', 'Synthetic float')`,
      Number(wallet[0]?.id)
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO disbursement_requests
        (request_code, requester_id, officer_id, amount, purpose_category, purpose_description, payee_phone, status)
       VALUES ('SYN-REQ-1', 8803, 8806, 1500, 'Client filing', 'Synthetic courier for a demo filing', '9000001888', 'PENDING')`
    );
    await prisma
      .$executeRawUnsafe(
        `UPDATE staff_profiles SET exit_date = '2026-12-15' WHERE user_source = 'staff_users' AND user_id = 8808`
      )
      .catch(() => undefined);
    await prisma.$executeRawUnsafe(
      `DELETE FROM rbac_user_permission_overrides WHERE user_id = 8803 AND permission_key = 'leads:view_all'`
    );
    await prisma.$executeRawUnsafe(
      `INSERT INTO rbac_user_permission_overrides (user_source, user_id, permission_key, effect, granted_by, reason)
       VALUES ('users', 8803, 'leads:view_all', 'grant', 8801, 'Synthetic demo grant')`
    );
    await prisma
      .$executeRawUnsafe(
        `UPDATE leads SET source = 'Facebook', lead_note = 'Synthetic Facebook import sample' WHERE id = 880011`
      )
      .catch(() => undefined);
    await prisma
      .$executeRawUnsafe(
        `UPDATE leads SET source = 'Excel', lead_note = 'Synthetic Excel import sample' WHERE id = 880012`
      )
      .catch(() => undefined);
  });

  console.log('');
  console.log('Synthetic seed finished.');
  console.log('Staff and client password: Demo@12345');
  console.log('Admin: admin@demo.crm.local');
  console.log('Operations: ops.manager@demo.crm.local');
  console.log('Sales queue: sales.agent@demo.crm.local');
}

main()
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
