import sql from 'mssql'
import { servError, dataFound, noData } from '../../res.mjs';
import { checkIsNumber, isEqualNumber, ISOString } from '../../helper_functions.mjs'


const ArrivalMaster = () => {

    const getArrivalEntry = async (req, res) => {
        try {
            const Fromdate = req.query?.Fromdate ? ISOString(req.query.Fromdate) : ISOString();
            const Todate = req.query?.Todate ? ISOString(req.query.Todate) : ISOString();
            const FromGodown = checkIsNumber(req?.query?.FromGodown) ? req?.query?.FromGodown : null;
            const ToGodown = checkIsNumber(req?.query?.ToGodown) ? req?.query?.ToGodown : null;
            const ProductId = checkIsNumber(req?.query?.ProductId) ? req?.query?.ProductId : null;
            const converted = isEqualNumber(req?.query?.convertedStatus, 1);
            const notConverted = isEqualNumber(req?.query?.convertedStatus, 0);

            const rawVoucherGroup =
                req.query?.VoucherGroup ??
                req.query?.voucherGroup ??
                req.query?.Voucher_Group ??
                req.query?.VoucherGroupId ??
                req.query?.voucherGroupId ??
                '';

            const voucherGroupTokens = String(rawVoucherGroup)
                .split(',')
                .map(v => v.trim())
                .filter(v => v && v.toLowerCase() !== 'all');

            const includeUnassigned = voucherGroupTokens.some(v => v.toLowerCase() === 'unassigned');
            const numericGroupIds = voucherGroupTokens
                .filter(v => /^\d+$/.test(v))
                .map(v => Number(v));
            const namedGroups = voucherGroupTokens
                .filter(v => v.toLowerCase() !== 'unassigned' && !/^\d+$/.test(v));

            const request = new sql.Request()
                .input('Fromdate', sql.Date, Fromdate)
                .input('Todate', sql.Date, Todate)
                .input('FromGodown', sql.Int, FromGodown)
                .input('ToGodown', sql.Int, ToGodown)
                .input('ProductId', sql.Int, ProductId);

            numericGroupIds.forEach((idVal, idx) => {
                request.input(`VoucherGroupId${idx}`, sql.BigInt, idVal);
            });

            namedGroups.forEach((grp, idx) => {
                request.input(`VoucherGroupName${idx}`, sql.NVarChar(150), grp);
            });

            const filterConditions = [];
            if (includeUnassigned) {
                filterConditions.push(`NOT EXISTS (
                    SELECT 1
                    FROM tbl_Voucher_Group_Details AS vgd_u
                    INNER JOIN tbl_Voucher_Group AS vg_u
                        ON vg_u.Voucher_Group_Id = vgd_u.Voucher_Group_Id
                    WHERE vgd_u.Voucher_Id = tm.VoucherType
                      AND LTRIM(RTRIM(ISNULL(vg_u.Group_Name, ''))) <> ''
                )`);
            }
            if (numericGroupIds.length > 0) {
                filterConditions.push(`EXISTS (
                    SELECT 1
                    FROM tbl_Voucher_Group_Details AS vgd_id
                    INNER JOIN tbl_Voucher_Group AS vg_id
                        ON vg_id.Voucher_Group_Id = vgd_id.Voucher_Group_Id
                    WHERE vgd_id.Voucher_Id = tm.VoucherType
                      AND vg_id.Voucher_Group_Id IN (${numericGroupIds.map((_, idx) => `@VoucherGroupId${idx}`).join(', ')})
                )`);
            }
            if (namedGroups.length > 0) {
                filterConditions.push(`EXISTS (
                    SELECT 1
                    FROM tbl_Voucher_Group_Details AS vgd_nm
                    INNER JOIN tbl_Voucher_Group AS vg_nm
                        ON vg_nm.Voucher_Group_Id = vgd_nm.Voucher_Group_Id
                    WHERE vgd_nm.Voucher_Id = tm.VoucherType
                      AND LOWER(LTRIM(RTRIM(vg_nm.Group_Name))) IN (${namedGroups.map((_, idx) => `LOWER(LTRIM(RTRIM(@VoucherGroupName${idx})))`).join(', ')})
                )`);
            }

            const voucherGroupFilterClause = filterConditions.length > 0
                ? ` AND (${filterConditions.join(' OR ')})`
                : '';

            const rawVoucherType =
                req.query?.VoucherType ??
                req.query?.voucherType ??
                req.query?.Voucher_Type ??
                req.query?.VoucherTypeId ??
                req.query?.voucherTypeId ??
                '';

            const voucherTypeTokens = String(rawVoucherType)
                .split(',')
                .map(v => v.trim())
                .filter(v => v && v.toLowerCase() !== 'all');

            const includeUnknownVoucherType = voucherTypeTokens.some(v => v.toLowerCase() === 'unknown');
            const numericVoucherTypeIds = voucherTypeTokens
                .filter(v => /^-?\d+$/.test(v))
                .map(v => Number(v));
            const namedVoucherTypes = voucherTypeTokens
                .filter(v => v.toLowerCase() !== 'unknown' && !/^-?\d+$/.test(v));

            numericVoucherTypeIds.forEach((idVal, idx) => {
                request.input(`VoucherTypeId${idx}`, sql.Int, idVal);
            });

            namedVoucherTypes.forEach((vtName, idx) => {
                request.input(`VoucherTypeName${idx}`, sql.NVarChar(150), vtName);
            });

            const vtFilterConditions = [];
            if (includeUnknownVoucherType) {
                vtFilterConditions.push(`(tm.VoucherType IS NULL OR vt.Vocher_Type_Id IS NULL OR LTRIM(RTRIM(ISNULL(vt.Voucher_Type, ''))) = '')`);
            }
            if (numericVoucherTypeIds.length > 0) {
                vtFilterConditions.push(`tm.VoucherType IN (${numericVoucherTypeIds.map((_, idx) => `@VoucherTypeId${idx}`).join(', ')})`);
            }
            if (namedVoucherTypes.length > 0) {
                vtFilterConditions.push(`LOWER(LTRIM(RTRIM(vt.Voucher_Type))) IN (${namedVoucherTypes.map((_, idx) => `LOWER(LTRIM(RTRIM(@VoucherTypeName${idx})))`).join(', ')})`);
            }

            const voucherTypeFilterClause = vtFilterConditions.length > 0
                ? ` AND (${vtFilterConditions.join(' OR ')})`
                : '';

            const result = await request.query(`
                    SELECT 
    	                td.*,
		                pm.Product_Name,
                        COALESCE(gm_from.Godown_Name, 'Unknown') AS FromLocation,
                        COALESCE(gm_to.Godown_Name, 'Unknown') AS ToLocation,
                        ttc.Arrival_Id, 
                        ttc.Trip_Id,
                        tm.Narration,
                        tm.concern AS Concern_Id,
                        COALESCE(NULLIF(LTRIM(RTRIM(rm.Retailer_Name)), ''), NULLIF(LTRIM(RTRIM(td.Concern)), '')) AS Trip_Concern,
                        tm.VoucherType AS Voucher_Type_Id,
                        COALESCE(NULLIF(LTRIM(RTRIM(tm.BillType)), ''), 'Unknown') AS Bill_Type,
                        COALESCE(NULLIF(LTRIM(RTRIM(vt.Voucher_Type)), ''), 'Unknown') AS Voucher_Type,
                        COALESCE(vg_map.Voucher_Group, 'Unassigned') AS Voucher_Group,
                        COALESCE ((
                            SELECT TOP (1) 1
                            FROM tbl_PurchaseOrderDeliveryDetails 
                            WHERE Trip_Item_SNo = td.Arr_Id
                        ), 0) AS ConvertedAsOrder, 
                        COALESCE ((
                            SELECT TOP (1) 1
                            FROM tbl_Purchase_Order_Inv_Stock_Info 
                            WHERE DeliveryId = td.Arr_Id
                        ), 0) AS ConvertedAsInvoice,
                        COALESCE(cb.Name, 'Not found') AS createdByGet,
                        CASE WHEN tm.TripStatus IN ('Canceled', 'Cancelled') THEN 1 ELSE 0 END AS isCancelledTrip
                    FROM tbl_Trip_Arrival AS td
                    LEFT JOIN tbl_Product_Master AS pm
                        ON pm.Product_Id = td.Product_Id
                    LEFT JOIN tbl_Godown_Master AS gm_from
                        ON gm_from.Godown_Id = td.From_Location
                    LEFT JOIN tbl_Godown_Master AS gm_to
                        ON gm_to.Godown_Id = td.To_Location
                    LEFT JOIN tbl_Trip_Details AS ttc
                        ON ttc.Arrival_Id =  td.Arr_Id
                    LEFT JOIN tbl_Trip_Master AS tm
                        ON tm.Trip_Id = ttc.Trip_Id
                    LEFT JOIN tbl_Retailers_Master AS rm
                        ON rm.Retailer_Id = tm.concern
                    LEFT JOIN tbl_Voucher_Type AS vt
                        ON vt.Vocher_Type_Id = tm.VoucherType
                    LEFT JOIN (
                        SELECT
                            vgd_sub.Voucher_Id,
                            STUFF((
                                SELECT DISTINCT ', ' + LTRIM(RTRIM(vg_i.Group_Name))
                                FROM tbl_Voucher_Group_Details AS vgd_i
                                INNER JOIN tbl_Voucher_Group AS vg_i
                                    ON vg_i.Voucher_Group_Id = vgd_i.Voucher_Group_Id
                                WHERE vgd_i.Voucher_Id = vgd_sub.Voucher_Id
                                  AND LTRIM(RTRIM(ISNULL(vg_i.Group_Name, ''))) <> ''
                                FOR XML PATH(''), TYPE
                            ).value('.', 'NVARCHAR(MAX)'), 1, 2, '') AS Voucher_Group
                        FROM (SELECT DISTINCT Voucher_Id FROM tbl_Voucher_Group_Details) AS vgd_sub
                    ) AS vg_map
                        ON vg_map.Voucher_Id = tm.VoucherType
                    LEFT JOIN tbl_Users AS cb ON cb.UserId = td.Created_By
                    WHERE 
		                td.Arrival_Date BETWEEN @Fromdate AND @Todate
                        ${FromGodown ? ' AND td.From_Location = @FromGodown ' : ''}
                        ${ToGodown ? ' AND td.To_Location = @ToGodown ' : ''}
                        ${ProductId ? ' AND td.Product_Id = @ProductId ' : ''}
                        ${converted ? ' AND ttc.Arrival_Id IS NOT NULL ' : ''}
                        ${notConverted ? ' AND ttc.Arrival_Id IS NULL ' : ''}
                        ${voucherGroupFilterClause}
                        ${voucherTypeFilterClause}
                    -- alter history
                    SELECT ah.*, u.Name AS alterByGet 
                    FROM tbl_Alteration_History AS ah
                    LEFT JOIN tbl_Users AS u ON u.UserId = ah.alterBy
                    WHERE 
                        alteredTable = 'tbl_Trip_Arrival' 
                        AND alteredRowId IN (SELECT Arr_Id FROM tbl_Trip_Arrival WHERE Arrival_Date BETWEEN @Fromdate AND @Todate)`
            );

            const [arrival, alterHistory] = result.recordsets;

            const arrivalWithHistory = arrival.map(({ Trip_Concern, ...item }) => ({
                ...item,
                Concern: Trip_Concern || item.Concern || '',
                alterationHistory: alterHistory.filter(ah => isEqualNumber(ah.alteredRowId, item.Arr_Id))
            }))

            if (arrivalWithHistory.length > 0) {
                dataFound(res, arrivalWithHistory)
            } else {
                noData(res)
            }
        } catch (e) {
            servError(e, res);
        }
    }

    return {
        getArrivalEntry
    }
}

export default ArrivalMaster();