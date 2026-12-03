import './patchTediousTls.mjs';
import sql from 'mssql';
import dotenv from 'dotenv';
dotenv.config();

export let portalPool = null;



export const connectDB = async () => {
    let config = {
        server: process.env.SERVER,
        port: Number(process.env.DB_PORT),
        database: process.env.DATABASE,
        user: process.env.USER,
        password: process.env.PASSWORD,
        driver: "SQL Server",
        connectionTimeout: 30000,
        requestTimeout: 0, // 0 = no timeout (allows long-running queries/SPs to take their own time)
        options: {
            trustServerCertificate: true,
            enableArithAbort: true,
            requestTimeout: 0,
        },
    };
    if (process.env.INSTANCE) {
        config.options.instanceName = process.env.INSTANCE;
    }

    try {
        portalPool = await sql.connect(config);
        console.log("Connected Successfully ✔");
    } catch (err) {
        console.log("DB Connection Error:", err);
    }
};