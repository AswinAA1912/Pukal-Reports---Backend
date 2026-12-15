/**
 * Returns a SQL subquery for active (non-canceled) trip mapping lines
 * for either purchase orders ('PO') or purchase invoices ('PI').
 */
export const activeMapSql = (docType) => {
    const isOrder = String(docType).toUpperCase() === 'PO';
    const tableName = isOrder ? 'tbl_Trip_PO_Map' : 'tbl_Trip_PI_Map';
    const docCol = isOrder ? 'PO_Id' : 'PIN_Id';

    return `
        SELECT
            m.${docCol} AS Doc_Id,
            m.Map_Id,
            m.Arr_Id,
            m.Item_Id,
            m.Map_Qty,
            m.Trip_Id
        FROM ${tableName} AS m
        JOIN tbl_Trip_Master AS tm_active
            ON tm_active.Trip_Id = m.Trip_Id
        WHERE COALESCE(tm_active.TripStatus, '') NOT IN ('Canceled', 'Cancelled')
    `;
};

/**
 * Returns a SQL subquery mapping purchase orders to active purchase invoices
 * across direct order links (tbl_Purchase_Order_Inv_Gen_Order), manual maps
 * (tbl_PO_PI_Map), and shared trip arrival lines (tbl_Trip_PO_Map / tbl_Trip_PI_Map).
 */
export const orderInvoiceQtySql = ({ poIn }) => `
    SELECT
        o.Order_Id AS PO_Id,
        pigi.PIN_Id,
        pisi.Item_Id,
        SUM(COALESCE(pisi.Act_Qty, 0)) AS Qty,
        CAST('DIRECT' AS NVARCHAR(10)) AS Link_Type
    FROM tbl_Purchase_Order_Inv_Gen_Order AS o
    JOIN tbl_Purchase_Order_Inv_Gen_Info AS pigi
        ON pigi.PIN_Id = o.PIN_Id
       AND COALESCE(pigi.Cancel_status, '0') = '0'
    JOIN tbl_Purchase_Order_Inv_Stock_Info AS pisi
        ON pisi.PIN_Id = pigi.PIN_Id
    WHERE o.Order_Id IN (${poIn})
    GROUP BY o.Order_Id, pigi.PIN_Id, pisi.Item_Id

    UNION ALL

    SELECT
        m.PO_Id,
        m.PIN_Id,
        m.Item_Id,
        SUM(COALESCE(m.Map_Qty, 0)) AS Qty,
        CAST('MANUAL' AS NVARCHAR(10)) AS Link_Type
    FROM tbl_PO_PI_Map AS m
    JOIN tbl_Purchase_Order_Inv_Gen_Info AS pigi
        ON pigi.PIN_Id = m.PIN_Id
       AND COALESCE(pigi.Cancel_status, '0') = '0'
    WHERE m.PO_Id IN (${poIn})
      AND NOT EXISTS (
          SELECT 1
          FROM tbl_Purchase_Order_Inv_Gen_Order AS o
          WHERE o.Order_Id = m.PO_Id AND o.PIN_Id = m.PIN_Id
      )
    GROUP BY m.PO_Id, m.PIN_Id, m.Item_Id

    UNION ALL

    SELECT
        t.PO_Id,
        t.PIN_Id,
        t.Item_Id,
        SUM(t.LineQty) AS Qty,
        CAST('TRIP' AS NVARCHAR(10)) AS Link_Type
    FROM (
        SELECT
            po.PO_Id,
            pi.PIN_Id,
            po.Item_Id,
            CASE
                WHEN po.poQty <= 0 OR pi.piQty <= 0 OR po.totPoQty <= 0 THEN CAST(0 AS DECIMAL(18, 2))
                WHEN (pi.piQty * (po.poQty / po.totPoQty)) > po.poQty THEN CAST(po.poQty AS DECIMAL(18, 2))
                ELSE CAST(pi.piQty * (po.poQty / po.totPoQty) AS DECIMAL(18, 2))
            END AS LineQty
        FROM (
            SELECT
                m.PO_Id,
                m.Trip_Id,
                m.Arr_Id,
                m.Item_Id,
                SUM(COALESCE(m.Map_Qty, 0)) AS poQty,
                SUM(SUM(COALESCE(m.Map_Qty, 0))) OVER (PARTITION BY m.Trip_Id, m.Arr_Id, m.Item_Id) AS totPoQty
            FROM tbl_Trip_PO_Map AS m
            JOIN tbl_Trip_Master AS tm_active
                ON tm_active.Trip_Id = m.Trip_Id
               AND COALESCE(tm_active.TripStatus, '') NOT IN ('Canceled', 'Cancelled')
            GROUP BY m.PO_Id, m.Trip_Id, m.Arr_Id, m.Item_Id
        ) AS po
        JOIN (
            SELECT
                m.PIN_Id,
                m.Trip_Id,
                m.Arr_Id,
                m.Item_Id,
                SUM(COALESCE(m.Map_Qty, 0)) AS piQty
            FROM tbl_Trip_PI_Map AS m
            JOIN tbl_Purchase_Order_Inv_Gen_Info AS pigi
                ON pigi.PIN_Id = m.PIN_Id
               AND COALESCE(pigi.Cancel_status, '0') = '0'
            GROUP BY m.PIN_Id, m.Trip_Id, m.Arr_Id, m.Item_Id
        ) AS pi
            ON pi.Trip_Id = po.Trip_Id
           AND pi.Arr_Id = po.Arr_Id
           AND pi.Item_Id = po.Item_Id
        WHERE po.PO_Id IN (${poIn})
          AND NOT EXISTS (
              SELECT 1
              FROM tbl_Purchase_Order_Inv_Gen_Order AS o
              WHERE o.Order_Id = po.PO_Id AND o.PIN_Id = pi.PIN_Id
          )
          AND NOT EXISTS (
              SELECT 1
              FROM tbl_PO_PI_Map AS mp
              WHERE mp.PO_Id = po.PO_Id AND mp.PIN_Id = pi.PIN_Id
          )
    ) AS t
    GROUP BY t.PO_Id, t.PIN_Id, t.Item_Id
`;
