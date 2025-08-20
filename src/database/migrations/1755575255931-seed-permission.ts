import { MigrationInterface, QueryRunner } from 'typeorm';
import { PermissionEvent } from '../entities/PermissionEvent';
import { AppDataSource } from '../../../data-source';

export class SeedPermission1755575255931 implements MigrationInterface {
  name = 'SeedPermission1755575255931';

  public async up(queryRunner: QueryRunner): Promise<void> {
    const repo = AppDataSource.getRepository(PermissionEvent);

    await repo.insert([
      { display_name: 'Quét vé', code: 'SCAN_TICKET' },
      { display_name: 'Xem báo cáo check-in', code: 'VIEW_CHECKIN_REPORT' },
      { display_name: 'Quản lý thành viên', code: 'MANAGE_MEMBERS' },
      { display_name: 'Quản lý sơ đồ ghế', code: 'MANAGE_SEAT_MAP' },
      { display_name: 'Xem đơn hàng', code: 'VIEW_ORDERS' },
      { display_name: 'Gửi email khách hàng', code: 'SEND_CUSTOMER_EMAIL' },
      { display_name: 'Xuất báo cáo đơn hàng', code: 'EXPORT_ORDER_REPORT' },
      { display_name: 'Xem doanh thu', code: 'VIEW_REVENUE' },
      {
        display_name: 'Xem phân tích Marketing',
        code: 'VIEW_MARKETING_ANALYTICS',
      },
      { display_name: 'Quản lý voucher', code: 'MANAGE_VOUCHERS' },
      { display_name: 'Chỉnh sửa sự kiện', code: 'EDIT_EVENT' },
    ]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DELETE FROM permission_event`);
  }
}
