import sql from 'mssql'
import { servError, dataFound, noData } from '../../res.mjs';
import { checkIsNumber, isEqualNumber, ISOString } from '../../helper_functions.mjs'
import {
    collectPinIdsFromRow,
    fetchPinInvoiceAndPaymentDetails,
    buildPinSummaryForRow,
} from './purchaseArrivalLinks.mjs';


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
                        COALESCE(los.Stock_Group, '') AS Stock_Group,
                        COALESCE(gm_from.Godown_Name, 'Unknown') AS FromLocation,
                        COALESCE(gm_to.Godown_Name, 'Unknown') AS ToLocation,
                        ttc.Arrival_Id, 
                        ttc.Trip_Id,
                        tm.TR_INV_ID,
                        tm.Trip_Date,
                        tm.Vehicle_No,
                        tm.TripStatus,
                        tm.Narration,
                        tm.concern AS Concern_Id,
                        COALESCE(NULLIF(LTRIM(RTRIM(rm.Retailer_Name)), ''), NULLIF(LTRIM(RTRIM(td.Concern)), '')) AS Trip_Concern,
                        tm.VoucherType AS Voucher_Type_Id,
                        COALESCE(NULLIF(LTRIM(RTRIM(tm.BillType)), ''), 'Unknown') AS Bill_Type,
                        COALESCE(NULLIF(LTRIM(RTRIM(vt.Voucher_Type)), ''), 'Unknown') AS Voucher_Type,
                        COALESCE(vg_map.Voucher_Group, 'Unassigned') AS Voucher_Group,
                        poLink.PO_Id,
                        poLink.PO_Id AS Order_Id,
                        poLink.Po_Inv_No AS PO_No,
                        poLink.Po_Date AS PO_Date,
                        piLink.PIN_Id,
                        piLink.PIN_Id AS Pin_Id,
                        piLink.PIN_Id AS Trans_Id,
                        piLink.PIN_Ids,
                        piLink.Purchase_Inv_No,
                        piLink.Purchase_Inv_Nos,
                        piLink.Ref_Po_Inv_No,
                        piLink.Purchase_Inv_Date,
                        piLink.Purchase_Inv_Amount,
                        CASE WHEN poLink.PO_Id IS NOT NULL THEN 1 ELSE 0 END AS ConvertedAsOrder,
                        CASE WHEN piLink.PIN_Id IS NOT NULL THEN 1 ELSE 0 END AS ConvertedAsInvoice,
                        COALESCE(cb.Name, 'Not found') AS createdByGet,
                        CASE WHEN tm.TripStatus IN ('Canceled', 'Cancelled') THEN 1 ELSE 0 END AS isCancelledTrip
                    FROM tbl_Trip_Arrival AS td
                    LEFT JOIN tbl_Product_Master AS pm
                        ON pm.Product_Id = td.Product_Id
                    OUTER APPLY (
                        SELECT TOP (1) Stock_Group
                        FROM tbl_Stock_LOS
                        WHERE Pro_Id = td.Product_Id
                    ) AS los
                    LEFT JOIN tbl_Godown_Master AS gm_from
                        ON gm_from.Godown_Id = td.From_Location
                    LEFT JOIN tbl_Godown_Master AS gm_to
                        ON gm_to.Godown_Id = td.To_Location
                    LEFT JOIN tbl_Trip_Details AS ttc
                        ON ttc.Arrival_Id = td.Arr_Id
                    LEFT JOIN tbl_Trip_Master AS tm
                        ON tm.Trip_Id = ttc.Trip_Id
                    LEFT JOIN tbl_Retailers_Master AS rm
                        ON rm.Retailer_Id = tm.concern
                    LEFT JOIN tbl_Voucher_Type AS vt
                        ON vt.Vocher_Type_Id = tm.VoucherType
                    OUTER APPLY (
                        SELECT STRING_AGG(LTRIM(RTRIM(vg.Group_Name)), ', ') AS Voucher_Group
                        FROM tbl_Voucher_Group_Details AS vgd
                        INNER JOIN tbl_Voucher_Group AS vg
                            ON vg.Voucher_Group_Id = vgd.Voucher_Group_Id
                        WHERE vgd.Voucher_Id = tm.VoucherType
                          AND LTRIM(RTRIM(ISNULL(vg.Group_Name, ''))) <> ''
                    ) AS vg_map
                    LEFT JOIN tbl_Users AS cb
                        ON cb.UserId = COALESCE(td.Created_By, tm.Created_By)
                    OUTER APPLY (
                        SELECT TOP (1)
                            src.PO_Id,
                            po.Po_Inv_No,
                            po.Po_Date
                        FROM (
                            SELECT t.PO_Id, 1 AS Priority
                            FROM tbl_Trip_PO_Map AS t
                            WHERE t.Arr_Id = td.Arr_Id
                               OR (t.Trip_Id = ttc.Trip_Id AND t.Item_Id = td.Product_Id)
                               OR t.Trip_Id = ttc.Trip_Id
                            UNION ALL
                            SELECT pod.OrderId AS PO_Id, 2 AS Priority
                            FROM tbl_PurchaseOrderDeliveryDetails AS pod
                            WHERE pod.Trip_Id = ttc.Trip_Id
                              AND (pod.ItemId IS NULL OR pod.ItemId = td.Product_Id)
                            UNION ALL
                            SELECT pot.PO_Id, 3 AS Priority
                            FROM tbl_Purchase_Order_Trip_Info AS pot
                            WHERE pot.trip_id = ttc.Trip_Id
                        ) AS src
                        LEFT JOIN tbl_Purchase_Order_General_Info AS po
                            ON po.PO_Id = src.PO_Id
                        WHERE src.PO_Id IS NOT NULL
                        ORDER BY src.Priority ASC, src.PO_Id DESC
                    ) AS poLink
                    OUTER APPLY (
                        SELECT
                            MAX(CASE WHEN piSrc.rn = 1 THEN piSrc.PIN_Id END) AS PIN_Id,
                            STRING_AGG(CAST(piSrc.PIN_Id AS NVARCHAR(30)), ', ') AS PIN_Ids,
                            MAX(CASE WHEN piSrc.rn = 1 THEN piSrc.Po_Inv_No END) AS Purchase_Inv_No,
                            STRING_AGG(piSrc.Po_Inv_No, ', ') AS Purchase_Inv_Nos,
                            MAX(CASE WHEN piSrc.rn = 1 THEN piSrc.Ref_Po_Inv_No END) AS Ref_Po_Inv_No,
                            MAX(CASE WHEN piSrc.rn = 1 THEN piSrc.Po_Entry_Date END) AS Purchase_Inv_Date,
                            MAX(CASE WHEN piSrc.rn = 1 THEN piSrc.Total_Invoice_value END) AS Purchase_Inv_Amount
                        FROM (
                            SELECT
                                pi_u.PIN_Id,
                                gi.Po_Inv_No,
                                gi.Ref_Po_Inv_No,
                                gi.Po_Entry_Date,
                                gi.Total_Invoice_value,
                                ROW_NUMBER() OVER (ORDER BY MIN(pi_u.Priority) ASC, pi_u.PIN_Id ASC) AS rn
                            FROM (
                                SELECT tpi.PIN_Id, 1 AS Priority
                                FROM tbl_Trip_PI_Map AS tpi
                                WHERE tpi.Arr_Id = td.Arr_Id
                                   OR (tpi.Trip_Id = ttc.Trip_Id AND tpi.Item_Id = td.Product_Id)
                                UNION ALL
                                SELECT si.PIN_Id, 2 AS Priority
                                FROM tbl_Purchase_Order_Inv_Stock_Info AS si
                                WHERE si.DeliveryId = td.Arr_Id
                                UNION ALL
                                SELECT iti.pin AS PIN_Id, 3 AS Priority
                                FROM tbl_Purchase_Order_Inv_Trip_Info AS iti
                                WHERE iti.tripid = ttc.Trip_Id
                                UNION ALL
                                SELECT go.PIN_Id, 4 AS Priority
                                FROM tbl_Purchase_Order_Inv_Gen_Order AS go
                                WHERE poLink.PO_Id IS NOT NULL AND go.Order_Id = poLink.PO_Id
                                UNION ALL
                                SELECT go1.PIN_Id, 5 AS Priority
                                FROM tbl_Purchase_Order_Inv_Gen_Order_1 AS go1
                                WHERE poLink.PO_Id IS NOT NULL AND go1.Order_Id = poLink.PO_Id
                                UNION ALL
                                SELECT ppm.PIN_Id, 6 AS Priority
                                FROM tbl_PO_PI_Map AS ppm
                                WHERE poLink.PO_Id IS NOT NULL AND ppm.PO_Id = poLink.PO_Id
                            ) AS pi_u
                            JOIN tbl_Purchase_Order_Inv_Gen_Info AS gi
                                ON gi.PIN_Id = pi_u.PIN_Id
                            WHERE COALESCE(gi.Cancel_status, '0') = '0'
                            GROUP BY
                                pi_u.PIN_Id,
                                gi.Po_Inv_No,
                                gi.Ref_Po_Inv_No,
                                gi.Po_Entry_Date,
                                gi.Total_Invoice_value
                        ) AS piSrc
                    ) AS piLink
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

            const [arrival = [], alterHistory = []] = result.recordsets || [];

            const uniquePinSet = new Set();
            arrival.forEach((item) => {
                collectPinIdsFromRow(item).forEach((pin) => uniquePinSet.add(pin));
            });

            const { invoiceMap, paymentMap } = await fetchPinInvoiceAndPaymentDetails(
                Array.from(uniquePinSet)
            );

            const arrivalWithHistory = arrival.map(({ Trip_Concern, ...item }) => {
                const pinList = collectPinIdsFromRow(item);
                const pinSummary = buildPinSummaryForRow(pinList, invoiceMap, paymentMap);

                return {
                    ...item,
                    Pin_Id: item.Pin_Id ?? item.PIN_Id ?? null,
                    PIN_Id: item.PIN_Id ?? null,
                    Trans_Id: item.Trans_Id ?? item.PIN_Id ?? null,
                    Concern: Trip_Concern || item.Concern || '',
                    ...pinSummary,
                    alterationHistory: alterHistory.filter(ah => isEqualNumber(ah.alteredRowId, item.Arr_Id))
                };
            });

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