-- =====================================================================
-- CS 631 Project Deliverable 3 - SmartHomeHub
-- Asfiya Misba (am4499) | Nistha Chauhan (nhc27)
-- DBMS: MySQL 8.0
-- Relational schema from Deliverable 2 (specialization mapped with Option A)
-- =====================================================================

DROP DATABASE IF EXISTS SmartHomeHub;
CREATE DATABASE SmartHomeHub;
USE SmartHomeHub;

-- ===================== TABLES =====================

CREATE TABLE CUSTOMER (
  CID     INT PRIMARY KEY AUTO_INCREMENT,
  Name    VARCHAR(100) NOT NULL,
  Address VARCHAR(200),
  Email   VARCHAR(100) NOT NULL,
  CONSTRAINT uq_customer_email UNIQUE (Email)               -- secondary key
);

CREATE TABLE PLAN (
  PID   INT PRIMARY KEY AUTO_INCREMENT,
  PName VARCHAR(50) NOT NULL,
  Cost  DECIMAL(8,2) NOT NULL,
  CONSTRAINT ck_plan_cost CHECK (Cost >= 0)
);

CREATE TABLE HUB (
  HID      INT PRIMARY KEY AUTO_INCREMENT,
  Location VARCHAR(100),
  `Date`   DATE,
  CID      INT NOT NULL,
  PID      INT NOT NULL,
  FOREIGN KEY (CID) REFERENCES CUSTOMER(CID) ON DELETE CASCADE,
  FOREIGN KEY (PID) REFERENCES PLAN(PID) ON DELETE RESTRICT
);

CREATE TABLE DEVICE (
  DID      INT PRIMARY KEY AUTO_INCREMENT,
  DevName  VARCHAR(100) NOT NULL,
  Status   VARCHAR(10) NOT NULL DEFAULT 'active',
  Category VARCHAR(30) NOT NULL,
  HID      INT NOT NULL,
  CONSTRAINT ck_device_status CHECK (Status IN ('active','inactive','offline')),
  CONSTRAINT uq_device_did_cat UNIQUE (DID, Category),   -- target for subclass FKs
  FOREIGN KEY (HID) REFERENCES HUB(HID) ON DELETE CASCADE
);

-- Specializations: composite FK (DID, Category) forces Category to match the
-- subclass, and since a DID has one Category, it enforces disjointness too.
CREATE TABLE S_CAMERA (
  DID        INT PRIMARY KEY,
  Category   VARCHAR(30) NOT NULL DEFAULT 'Camera',
  Resolution VARCHAR(20),
  ViewField  INT,
  CONSTRAINT ck_cam_cat CHECK (Category = 'Camera'),
  FOREIGN KEY (DID, Category) REFERENCES DEVICE(DID, Category) ON DELETE CASCADE
);

CREATE TABLE S_LOCK (
  DID          INT PRIMARY KEY,
  Category     VARCHAR(30) NOT NULL DEFAULT 'Lock',
  LockType     VARCHAR(30),
  BatteryLevel INT,
  CONSTRAINT ck_lock_cat CHECK (Category = 'Lock'),
  CONSTRAINT ck_lock_battery CHECK (BatteryLevel BETWEEN 0 AND 100),
  FOREIGN KEY (DID, Category) REFERENCES DEVICE(DID, Category) ON DELETE CASCADE
);

CREATE TABLE THERMOSTAT (
  DID      INT PRIMARY KEY,
  Category VARCHAR(30) NOT NULL DEFAULT 'Thermostat',
  MinTemp  DECIMAL(4,1),
  MaxTemp  DECIMAL(4,1),
  CONSTRAINT ck_thermo_cat CHECK (Category = 'Thermostat'),
  CONSTRAINT ck_thermo_temp CHECK (MinTemp < MaxTemp),
  FOREIGN KEY (DID, Category) REFERENCES DEVICE(DID, Category) ON DELETE CASCADE
);

CREATE TABLE READING (
  DID         INT NOT NULL,
  ReadID      INT NOT NULL,
  `Value`     DECIMAL(10,2),
  `TimeStamp` DATETIME NOT NULL,
  ReadingType VARCHAR(30),
  PRIMARY KEY (DID, ReadID),
  FOREIGN KEY (DID) REFERENCES DEVICE(DID) ON DELETE CASCADE
);

CREATE TABLE EVENT (
  DID         INT NOT NULL,
  EID         INT NOT NULL,
  `TimeStamp` DATETIME NOT NULL,
  Description VARCHAR(200),
  PRIMARY KEY (DID, EID),
  FOREIGN KEY (DID) REFERENCES DEVICE(DID) ON DELETE CASCADE
);

-- RULE and TRIGGER are reserved words in MySQL, so the tables are RULE_ and TRIGGER_
CREATE TABLE RULE_ (
  RID   INT PRIMARY KEY AUTO_INCREMENT,
  RName VARCHAR(100) NOT NULL,
  HID   INT NOT NULL,
  FOREIGN KEY (HID) REFERENCES HUB(HID) ON DELETE CASCADE
);

CREATE TABLE ACTION (
  AID        INT PRIMARY KEY AUTO_INCREMENT,
  ActionType VARCHAR(100) NOT NULL,
  DID        INT NOT NULL,                                  -- TARGETS (1,1)
  FOREIGN KEY (DID) REFERENCES DEVICE(DID) ON DELETE CASCADE
);

CREATE TABLE TRIGGER_ (
  TID         INT PRIMARY KEY AUTO_INCREMENT,
  `Condition` VARCHAR(200) NOT NULL,
  DID         INT NULL,                                     -- INFORMS optional
  FOREIGN KEY (DID) REFERENCES DEVICE(DID) ON DELETE SET NULL
);

CREATE TABLE EXECUTES (
  RID INT NOT NULL,
  AID INT NOT NULL,
  PRIMARY KEY (RID, AID),
  FOREIGN KEY (RID) REFERENCES RULE_(RID) ON DELETE CASCADE,
  FOREIGN KEY (AID) REFERENCES ACTION(AID) ON DELETE CASCADE
);

CREATE TABLE IS_ACTIVATED_BY (
  RID INT NOT NULL,
  TID INT NOT NULL,
  PRIMARY KEY (RID, TID),
  FOREIGN KEY (RID) REFERENCES RULE_(RID) ON DELETE CASCADE,
  FOREIGN KEY (TID) REFERENCES TRIGGER_(TID) ON DELETE CASCADE
);
