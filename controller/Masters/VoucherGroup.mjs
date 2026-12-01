import sql from 'mssql';
import { servError, sentData } from '../../res.mjs';

const VoucherGroup = () => {

    const getVoucherGroups = async (req, res) => {
        try {
            const groupName = req.query?.groupName || req.query?.Group_Name || null;
            const voucherGroupId = req.query?.voucherGroupId || req.query?.Voucher_Group_Id || null;

            let query = `
                SELECT
                    vg.Voucher_Group_Id,
                    LTRIM(RTRIM(vg.Group_Name)) AS Group_Name,
                    vgd.Group_Type,
                    vgd.Voucher_Id,
                    COALESCE(vt.Voucher_Type, 'Unknown') AS Voucher_Type,
                    COALESCE(vt.Voucher_Type, 'Unknown') AS Bill_Type
                FROM tbl_Voucher_Group AS vg
                LEFT JOIN tbl_Voucher_Group_Details AS vgd
                    ON vgd.Voucher_Group_Id = vg.Voucher_Group_Id
                LEFT JOIN tbl_Voucher_Type AS vt
                    ON vt.Vocher_Type_Id = vgd.Voucher_Id
                WHERE LTRIM(RTRIM(ISNULL(vg.Group_Name, ''))) <> ''
            `;

            const request = new sql.Request();

            if (voucherGroupId !== undefined && voucherGroupId !== null && String(voucherGroupId).trim() !== '' && !isNaN(Number(voucherGroupId))) {
                request.input('Voucher_Group_Id', sql.BigInt, Number(voucherGroupId));
                query += ` AND vg.Voucher_Group_Id = @Voucher_Group_Id`;
            }

            if (groupName && String(groupName).trim()) {
                request.input('Group_Name', sql.NVarChar(150), String(groupName).trim());
                query += ` AND LOWER(LTRIM(RTRIM(vg.Group_Name))) = LOWER(LTRIM(RTRIM(@Group_Name)))`;
            }

            query += ` ORDER BY vg.Voucher_Group_Id ASC, COALESCE(vt.Voucher_Type, 'Unknown') ASC`;

            const result = await request.query(query);
            sentData(res, result.recordset || []);
        } catch (e) {
            servError(e, res);
        }
    };

    return {
        getVoucherGroups
    };
};

export default VoucherGroup();
