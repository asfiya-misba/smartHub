-- Sample data for SmartHomeHub (from our Deliverable 2 SQL)
USE SmartHomeHub;

INSERT INTO CUSTOMER (CID, Name, Address, Email) VALUES
(1,'Alice Johnson','12 Maple St, Newark, NJ','alice@mail.com'),
(2,'Bob Smith','45 Oak Ave, Jersey City, NJ','bob@mail.com'),
(3,'Carla Gomez','78 Pine Rd, Hoboken, NJ','carla@mail.com'),
(4,'David Lee','9 Elm St, Paterson, NJ','david@mail.com'),
(5,'Emma Brown','31 Cedar Ln, Edison, NJ','emma@mail.com');

INSERT INTO PLAN (PID, PName, Cost) VALUES
(1,'Basic',9.99),
(2,'Standard',19.99),
(3,'Premium',34.99);

INSERT INTO HUB (HID, Location, `Date`, CID, PID) VALUES
(1,'Main House','2025-01-15',1,2),
(2,'Garage','2025-03-02',1,1),
(3,'Apartment','2025-02-10',2,2),
(4,'Condo','2025-05-20',3,3),
(5,'Cabin','2025-06-11',4,1),
(6,'Townhouse','2025-07-04',5,3);

INSERT INTO DEVICE (DID, DevName, Status, Category, HID) VALUES
(1,'Front Door Cam','active','Camera',1),
(2,'Front Door Lock','active','Lock',1),
(3,'Living Room Thermostat','active','Thermostat',1),
(4,'Living Room Light','active','Light',1),
(5,'Garage Cam','active','Camera',2),
(6,'Garage Motion Sensor','offline','Sensor',2),
(7,'Apt Door Lock','active','Lock',3),
(8,'Apt Thermostat','active','Thermostat',3),
(9,'Apt Hallway Cam','inactive','Camera',3),
(10,'Condo Thermostat','active','Thermostat',4),
(11,'Condo Door Lock','active','Lock',4),
(12,'Condo Humidity Sensor','active','Sensor',4),
(13,'Cabin Cam','offline','Camera',5),
(14,'Cabin Lock','active','Lock',5),
(15,'Townhouse Thermostat','active','Thermostat',6),
(16,'Townhouse Light','active','Light',6);

INSERT INTO S_CAMERA (DID, Resolution, ViewField) VALUES
(1,'1080p',110),(5,'4K',120),(9,'720p',90),(13,'1080p',100);

INSERT INTO S_LOCK (DID, LockType, BatteryLevel) VALUES
(2,'Deadbolt',85),(7,'Keypad',60),(11,'Deadbolt',92),(14,'Smart Latch',15);

INSERT INTO THERMOSTAT (DID, MinTemp, MaxTemp) VALUES
(3,16.0,28.0),(8,15.0,30.0),(10,17.0,27.0),(15,16.0,26.0);

INSERT INTO READING (DID, ReadID, `Value`, `TimeStamp`, ReadingType) VALUES
(3,1,21.5,'2026-08-05 08:00:00','Temperature'),
(3,2,22.1,'2026-08-20 18:00:00','Temperature'),
(3,3,20.8,'2026-09-10 07:30:00','Temperature'),
(3,4,19.9,'2026-10-02 22:00:00','Temperature'),
(8,1,18.2,'2026-08-12 06:00:00','Temperature'),
(8,2,17.5,'2026-09-15 06:00:00','Temperature'),
(8,3,16.9,'2026-10-12 06:00:00','Temperature'),
(10,1,22.0,'2026-09-01 12:00:00','Temperature'),
(10,2,23.4,'2026-10-05 12:00:00','Temperature'),
(15,1,20.0,'2026-10-08 09:00:00','Temperature'),
(15,2,21.3,'2026-10-20 09:00:00','Temperature'),
(2,1,85,'2026-09-01 00:00:00','Battery'),
(7,1,60,'2026-09-01 00:00:00','Battery'),
(14,1,15,'2026-10-01 00:00:00','Battery'),
(14,2,14,'2026-10-15 00:00:00','Battery'),
(12,1,48.5,'2026-08-25 10:00:00','Humidity'),
(12,2,52.0,'2026-09-25 10:00:00','Humidity'),
(12,3,55.2,'2026-10-25 10:00:00','Humidity'),
(6,1,1,'2026-08-30 23:10:00','Motion');

INSERT INTO EVENT (DID, EID, `TimeStamp`, Description) VALUES
(1,1,'2026-08-03 19:20:00','Motion detected'),
(1,2,'2026-08-18 02:15:00','Motion detected'),
(1,3,'2026-09-07 14:40:00','Person detected'),
(1,4,'2026-10-09 21:05:00','Motion detected'),
(1,5,'2026-10-21 03:30:00','Motion detected'),
(2,1,'2026-08-03 22:00:00','Door locked'),
(2,2,'2026-08-04 07:10:00','Door unlocked'),
(2,3,'2026-09-12 22:00:00','Door locked'),
(2,4,'2026-10-10 08:00:00','Door unlocked'),
(3,1,'2026-08-20 18:05:00','Temperature set to 22C'),
(3,2,'2026-09-10 07:35:00','Temperature set to 21C'),
(5,1,'2026-08-30 23:12:00','Motion detected'),
(5,2,'2026-09-22 01:45:00','Motion detected'),
(5,3,'2026-10-14 05:20:00','Motion detected'),
(7,1,'2026-09-05 18:30:00','Door unlocked'),
(7,2,'2026-09-05 23:00:00','Door locked'),
(7,3,'2026-10-02 18:15:00','Door unlocked'),
(8,1,'2026-08-12 06:05:00','Heating on'),
(8,2,'2026-10-12 06:05:00','Heating on'),
(10,1,'2026-09-01 12:10:00','Cooling on'),
(11,1,'2026-09-18 20:00:00','Door locked'),
(11,2,'2026-10-18 07:45:00','Door unlocked'),
(14,1,'2026-10-01 00:05:00','Low battery warning'),
(14,2,'2026-10-15 00:05:00','Low battery warning'),
(15,1,'2026-10-08 09:05:00','Temperature set to 20C'),
(4,1,'2026-08-10 19:00:00','Light turned on'),
(16,1,'2026-10-22 18:30:00','Light turned on'),
(12,1,'2026-09-25 10:05:00','High humidity alert');

INSERT INTO RULE_ (RID, RName, HID) VALUES
(1,'Night Lockdown',1),
(2,'Away Mode',1),
(3,'Garage Motion Alert',2),
(4,'Eco Heating',3),
(5,'Auto Lock Door',3),
(6,'Morning Warmup',4),
(7,'Cabin Door Watch',5),
(8,'Evening Lights',6);

INSERT INTO ACTION (AID, ActionType, DID) VALUES
(1,'Lock door',2),
(2,'Start recording',1),
(3,'Send notification',5),
(4,'Set temperature 19C',8),
(5,'Lock door',7),
(6,'Set temperature 22C',10),
(7,'Start recording',13),
(8,'Turn on light',16),
(9,'Set temperature 16C',3),
(10,'Lock door',14);

INSERT INTO TRIGGER_ (TID, `Condition`, DID) VALUES
(1,'Time = 22:00',NULL),
(2,'Motion detected',5),
(3,'Temperature < 18C',8),
(4,'Door closed',7),
(5,'Time = 06:30',NULL),
(6,'Door opened',14),
(7,'Sunset',NULL),
(8,'Customer away',NULL);

INSERT INTO EXECUTES (RID, AID) VALUES
(1,1),(1,2),(2,1),(2,9),(3,3),(4,4),(5,5),(6,6),(7,7),(7,10),(8,8);

INSERT INTO IS_ACTIVATED_BY (RID, TID) VALUES
(1,1),(2,8),(3,2),(4,3),(5,4),(6,5),(7,6),(8,7);
