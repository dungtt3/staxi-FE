export interface Customer {
  id: string;
  tenantId: string;
  name: string;
  /** Mã số thuế: 10 digits, or 10 + "-" + 3 for a branch. */
  taxCode: string;
  contact: string;
  phone: string;
  email?: string;
  address: string;
  active: boolean;
  updatedAt: string;
}

const now = '2026-12-10T14:05:12+07:00';
export const CUSTOMERS: Customer[] = [
  { id: 'c1', tenantId: 'hn', name: 'Công ty CP Thép Việt Ý', taxCode: '0101234567', contact: 'Nguyễn Thu Hà', phone: '0912345678', email: 'ha.nt@thepvietyi.vn', address: 'KCN Phố Nối A, Văn Lâm, Hưng Yên', active: true, updatedAt: now },
  { id: 'c2', tenantId: 'hn', name: 'Công ty TNHH Điện tử Minh Phát', taxCode: '0102345678', contact: 'Trần Quốc Tuấn', phone: '0987654321', email: 'tuan.tq@minhphat.vn', address: 'KCN Thăng Long, Đông Anh, Hà Nội', active: true, updatedAt: now },
  { id: 'c3', tenantId: 'hn', name: 'Công ty CP Thực phẩm Hà Thành', taxCode: '0103456789', contact: 'Lê Văn Khoa', phone: '0904111222', address: '125 Nguyễn Trãi, Thanh Xuân, Hà Nội', active: true, updatedAt: now },
  { id: 'c4', tenantId: 'hn', name: 'Công ty TNHH Bao bì Đông Á', taxCode: '0104567890', contact: 'Phạm Thị Lan', phone: '0936777888', email: 'lan.pt@baobidonga.vn', address: 'KCN Quang Minh, Mê Linh, Hà Nội', active: true, updatedAt: now },
  { id: 'c5', tenantId: 'hn', name: 'Công ty CP Xi măng Bắc Sơn', taxCode: '0105678901-001', contact: 'Đỗ Mạnh Hùng', phone: '0915333444', address: 'Kim Bảng, Hà Nam', active: false, updatedAt: now },
  { id: 'c6', tenantId: 'hcm', name: 'Công ty TNHH Nông sản Miền Nam', taxCode: '0301234567', contact: 'Võ Thị Mai', phone: '0909555666', email: 'mai.vt@nongsanmn.vn', address: 'KCN Tân Tạo, Bình Tân, TP.HCM', active: true, updatedAt: now },
  { id: 'c7', tenantId: 'hcm', name: 'Công ty CP Nhựa Sài Gòn', taxCode: '0302345678', contact: 'Huỳnh Minh Tâm', phone: '0938222333', address: 'KCN Vĩnh Lộc, Bình Chánh, TP.HCM', active: true, updatedAt: now },
  { id: 'c8', tenantId: 'hp', name: 'Công ty TNHH Logistics Đình Vũ', taxCode: '0201234567', contact: 'Bùi Văn Long', phone: '0912888999', address: 'KCN Đình Vũ, Hải An, Hải Phòng', active: true, updatedAt: now },
];
