import sql from 'mssql';

/**
 * Extracts unique positive integer PIN_Id strings from scalar PIN_Id and CSV PIN_Ids fields.
 */
export const collectPinIdsFromRow = (row) => {
    const pinList = [];
    const pushPin = (val) => {
        if (val === null || val === undefined) return;
        const s = String(val).trim();
        if (/^\d+$/.test(s) && Number(s) > 0 && !pinList.includes(s)) {
            pinList.push(s);
        }
    };

    pushPin(row?.PIN_Id ?? row?.Pin_Id);
    if (row?.PIN_Ids) {
        String(row.PIN_Ids)
            .split(',')
            .forEach((part) => pushPin(part));
    }
    return pinList;
};

/**
 * Batch-fetches Purchase Invoice headers and Payment/Journal settlements for a set of PIN_Ids,
 * matching dbo.Trans_Purchase_Payment_List_Fn(@Pin_Id) for PAYMENT and JOURNAL rows.
 */
export const fetchPinInvoiceAndPaymentDetails = async (pinIds) => {
    const uniquePins = Array.from(
        new Set(
            (pinIds || [])
                .map((v) => String(v ?? '').trim())
                .filter((v) => /^\d+$/.test(v) && Number(v) > 0)
        )
    );

    const invoiceMap = new Map();
    const paymentMap = new Map();

    if (uniquePins.length === 0) {
        return { invoiceMap, paymentMap };
    }

    const pinReq = new sql.Request()
        .input('PinIdsCsv', sql.NVarChar(sql.MAX), uniquePins.join(','));

    const pinDetailsRes = await pinReq.query(`
        DECLARE @Pins TABLE (PIN_Id BIGINT PRIMARY KEY);
        INSERT INTO @Pins (PIN_Id)
        SELECT DISTINCT TRY_CAST(LTRIM(RTRIM(value)) AS BIGINT)
        FROM STRING_SPLIT(@PinIdsCsv, ',')
        WHERE TRY_CAST(LTRIM(RTRIM(value)) AS BIGINT) IS NOT NULL;

        SELECT
            R.PIN_Id,
            R.PIN_Id AS Pin_Id,
            R.PIN_Id AS Trans_Id,
            R.Po_Inv_No AS invoice_no,
            R.Ref_Po_Inv_No,
            CONVERT(date, R.Po_Entry_Date, 102) AS Ledger_Date,
            V.Voucher_Type AS voucher_name,
            C.Retailer_Name,
            R.Retailer_Id,
            R.Cancel_status,
            R.Total_Invoice_value,
            R.Narration,
            R.Created_on,
            UM.Name AS Created_By
        FROM @Pins AS P
        JOIN tbl_Purchase_Order_Inv_Gen_Info AS R ON R.PIN_Id = P.PIN_Id
        LEFT JOIN tbl_Voucher_Type AS V ON V.Vocher_Type_Id = R.Voucher_Type
        LEFT JOIN tbl_Retailers_Master AS C ON C.Retailer_Id = R.Retailer_Id
        LEFT JOIN tbl_Users AS UM ON UM.UserId = R.Created_by
        WHERE COALESCE(R.Cancel_status, '0') = '0';

        SELECT
            R.payment_invoice_no AS Invoice_no,
            CAST(0 AS DECIMAL(18, 2)) AS Cr_Amount,
            RB.Debit_Amo AS Dr_Amount,
            S.PIN_Id AS PIN_Id,
            S.PIN_Id AS Pin_Id,
            R.pay_id AS Trans_Id,
            R.payment_date AS Trans_Date,
            'PAYMENT' AS Particulars,
            3 AS ord
        FROM @Pins AS P
        JOIN tbl_Purchase_Order_Inv_Gen_Info AS S ON S.PIN_Id = P.PIN_Id
        JOIN tbl_Payment_Bill_Info AS RB ON RB.bill_name = S.Po_Inv_No
        JOIN tbl_Payment_General_Info AS R ON R.pay_id = RB.payment_id
        WHERE R.status <> '0'
          AND COALESCE(S.Cancel_status, '0') <> '1'

        UNION ALL

        SELECT
            R.JournalVoucherNo AS Invoice_no,
            CAST(0 AS DECIMAL(18, 2)) AS Cr_Amount,
            JD.Amount AS Dr_Amount,
            S.PIN_Id AS PIN_Id,
            S.PIN_Id AS Pin_Id,
            R.JournalId AS Trans_Id,
            R.JournalDate AS Trans_Date,
            'JOURNAL' AS Particulars,
            5 AS ord
        FROM @Pins AS P
        JOIN tbl_Purchase_Order_Inv_Gen_Info AS S ON S.PIN_Id = P.PIN_Id
        JOIN tbl_Journal_Bill_Reference AS JD ON JD.RefNo = S.Po_Inv_No
        JOIN tbl_Journal_General_Info AS R ON R.JournalId = JD.JournalId
        JOIN tbl_Journal_Entries_Info AS JE
            ON JE.JournalId = JD.JournalId AND JE.LineNum = JD.LineNum AND JE.DrCr = 'Dr'
        WHERE R.JournalStatus <> '0'
          AND JD.RefType = 'PURCHASE'
          AND COALESCE(S.Cancel_status, '0') <> '1';
    `);

    const [invRows = [], payRows = []] = pinDetailsRes.recordsets || [];
    invRows.forEach((inv) => {
        const key = String(inv.PIN_Id);
        if (!invoiceMap.has(key)) invoiceMap.set(key, []);
        invoiceMap.get(key).push(inv);
    });
    payRows.forEach((pay) => {
        const key = String(pay.PIN_Id);
        if (!paymentMap.has(key)) paymentMap.set(key, []);
        paymentMap.get(key).push(pay);
    });

    return { invoiceMap, paymentMap };
};

/**
 * Builds invoice and payment summary fields for an arrival row given its resolved PIN_Ids.
 */
export const buildPinSummaryForRow = (pinList, invoiceMap, paymentMap) => {
    const invoiceDetails = pinList.flatMap((pin) => invoiceMap.get(pin) || []);
    const paymentDetails = pinList.flatMap((pin) => paymentMap.get(pin) || []);
    const paymentInvNos = Array.from(new Set(paymentDetails.map((p) => p.Invoice_no).filter(Boolean)));
    const paidAmount = paymentDetails.reduce((sum, p) => sum + (Number(p.Dr_Amount) || 0), 0);

    return {
        Payment_Inv_No: paymentInvNos[0] ?? null,
        Payment_Inv_Nos: paymentInvNos.join(', ') || null,
        Paid_Amount: paidAmount,
        invoiceDetails,
        paymentDetails,
    };
};

/**
 * Resolves linked PO_Id and Purchase Invoice PIN_Id(s) for a single Trip_Id,
 * preserving per-product links where present while never conflating Trip_Id/ST_Inv_Id with PIN_Id.
 */
export const resolveTripPinAndPoLinks = async (tripId) => {
    const req = new sql.Request().input('TripId', sql.BigInt, tripId);
    const result = await req.query(`
        SELECT DISTINCT
            pod_po.PO_Id,
            po.Po_Inv_No AS PO_No,
            po.Po_Date AS PO_Date
        FROM (
            SELECT m.PO_Id FROM tbl_Trip_PO_Map AS m WHERE m.Trip_Id = @TripId
            UNION
            SELECT d.OrderId AS PO_Id FROM tbl_PurchaseOrderDeliveryDetails AS d WHERE d.Trip_Id = @TripId
            UNION
            SELECT t.PO_Id FROM tbl_Purchase_Order_Trip_Info AS t WHERE t.trip_id = @TripId
        ) AS pod_po
        LEFT JOIN tbl_Purchase_Order_General_Info AS po ON po.PO_Id = pod_po.PO_Id
        WHERE pod_po.PO_Id IS NOT NULL;

        ;WITH TripArrivals AS (
            SELECT td.Trip_Id, td.Arrival_Id AS Arr_Id, ta.Product_Id
            FROM tbl_Trip_Details AS td
            LEFT JOIN tbl_Trip_Arrival AS ta ON ta.Arr_Id = td.Arrival_Id
            WHERE td.Trip_Id = @TripId
        ),
        TripPoIds AS (
            SELECT m.PO_Id FROM tbl_Trip_PO_Map AS m WHERE m.Trip_Id = @TripId
            UNION
            SELECT d.OrderId AS PO_Id FROM tbl_PurchaseOrderDeliveryDetails AS d WHERE d.Trip_Id = @TripId
            UNION
            SELECT t.PO_Id FROM tbl_Purchase_Order_Trip_Info AS t WHERE t.trip_id = @TripId
        ),
        RawLinks AS (
            SELECT DISTINCT pm.PIN_Id, COALESCE(pm.Item_Id, ta.Product_Id) AS Product_Id, 1 AS Priority
            FROM tbl_Trip_PI_Map AS pm
            LEFT JOIN TripArrivals AS ta ON ta.Arr_Id = pm.Arr_Id
            WHERE pm.Trip_Id = @TripId
               OR pm.Arr_Id IN (SELECT Arr_Id FROM TripArrivals WHERE Arr_Id IS NOT NULL)

            UNION ALL

            SELECT DISTINCT si.PIN_Id, COALESCE(si.Item_Id, ta.Product_Id) AS Product_Id, 2 AS Priority
            FROM TripArrivals AS ta
            JOIN tbl_Purchase_Order_Inv_Stock_Info AS si ON si.DeliveryId = ta.Arr_Id
            WHERE ta.Arr_Id IS NOT NULL

            UNION ALL

            SELECT DISTINCT ti.pin AS PIN_Id, NULL AS Product_Id, 3 AS Priority
            FROM tbl_Purchase_Order_Inv_Trip_Info AS ti
            WHERE ti.tripid = @TripId

            UNION ALL

            SELECT DISTINCT go.PIN_Id, NULL AS Product_Id, 4 AS Priority
            FROM TripPoIds AS tp
            JOIN tbl_Purchase_Order_Inv_Gen_Order AS go ON go.Order_Id = tp.PO_Id

            UNION ALL

            SELECT DISTINCT go1.PIN_Id, NULL AS Product_Id, 5 AS Priority
            FROM TripPoIds AS tp
            JOIN tbl_Purchase_Order_Inv_Gen_Order_1 AS go1 ON go1.Order_Id = tp.PO_Id

            UNION ALL

            SELECT DISTINCT ppm.PIN_Id, ppm.Item_Id AS Product_Id, 6 AS Priority
            FROM TripPoIds AS tp
            JOIN tbl_PO_PI_Map AS ppm ON ppm.PO_Id = tp.PO_Id
        )
        SELECT DISTINCT
            rl.PIN_Id,
            rl.Product_Id,
            rl.Priority,
            gi.Po_Inv_No,
            gi.Ref_Po_Inv_No,
            gi.Po_Entry_Date,
            gi.Total_Invoice_value
        FROM RawLinks AS rl
        JOIN tbl_Purchase_Order_Inv_Gen_Info AS gi ON gi.PIN_Id = rl.PIN_Id
        WHERE COALESCE(gi.Cancel_status, '0') = '0'
        ORDER BY rl.Priority ASC, rl.PIN_Id ASC;
    `);

    const [poRows = [], pinRows = []] = result.recordsets || [];
    return { poRows, pinRows };
};
