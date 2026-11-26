const fs = require("fs");
const path = require("path");
const {
  Driver,
  User,
  Role,
  Vehicle,
  DriverSubscription,
  SubscriptionPlan,
  OTP,
} = require("../Models");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const booking = require("../Models/booking");
const bookingItem = require("../Models/booking.Item");
const sendResponse = require("../Utils/reponse");
require("../config/firebaseAdmin");
const { Op, where } = require("sequelize");
const sendPushNotification = require("../Utils/notification");
const db = require("../config/database");

const { getMessaging } = require("firebase-admin/messaging");
const Booked = require("../Models/booked");
const generateOTP = require("../Utils/otp");

const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);

const DEFAULT_NOTIFICATION_ICON =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24" fill="%234CAF50"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>';

exports.create = async (req, res) => {
  try {
    const { username, email, mobile, password } = req.body;

    const password_hash = await bcrypt.hash(password, 10);

    const users = await User.create({
      username,
      email,
      mobile_no: mobile,
      password_hash,
      user_type: "DRIVER",
      status: 1,
      is_verified: 0,
    });
    res.send("Driver created successfully");
  } catch (error) {
    console.log(error);
    res.status(500).send(error.message);
  }
};

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;
    console.log(email, password);
    if (!email || !password) {
      return res.status(400).json({
        message: "Email and password are required",
      });
    }

    const user = await User.findOne({
      where: {
        email: email,
        user_type: "DRIVER",
        status: true,
      },
    });

    console.log(user, "Driver User Found");

    if (!user) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
      return res.status(401).json({
        message: "Invalid password",
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        type: user.user_type,
        status: user.status,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRES_IN || "30d",
      },
    );

    res.status(200).json({
      message: "Driver login successful",
      token: token,
    });
  } catch (error) {
    console.log(error);

    res.status(500).json({
      message: "Login failed",
      error: error.message,
    });
  }
};

exports.profile = async (req, res) => {
  try {
    const userId = req.user.id;
    const userType = req.user.type;

    const {
      firstName,
      lastName,
      gender,
      dateOfBirth,
      address,
      city,
      state,
      pincode,
      mobileNo,
      driverCode,
      licenseExpiryDate,
      experienceYears,
      aadhaarNumber,
      alternateMobile,
      drivingLicenseNo,
      licenseIssueDate,
      panNumber,
      emergencyContactName,
      emergencyContactNumber,
    } = req.body;

    let profileImage = req.files?.profileImage?.[0];
    let adharImage = req.files?.adharImage?.[0];
    let panCard = req.files?.panCard?.[0];
    let license = req.files?.licenseImage?.[0];

    if (profileImage) {
      profileImage = `/images/${userType}/${userId}/profile/${profileImage.filename}`;
    }

    if (adharImage) {
      adharImage = `/images/${userType}/${userId}/adharCard/${adharImage.filename}`;
    }
    if (panCard) {
      panCard = `/images/${userType}/${userId}/panCard/${panCard.filename}`;
    }
    if (license) {
      license = `/images/${userType}/${userId}/licenseImage/${license.filename}`;
    }

    const drivers = await Driver.findOne({ where: { user_id: req.user.id } });
    console.log(drivers.id);

    if (drivers?.id) {
      await Driver.update(
        {
          first_name: firstName,
          last_name: lastName,
          driver_code: `DRI-${new Date().getFullYear()}-${req.user.id}`,
          gender: gender,
          date_of_birth: dateOfBirth,
          profile_image: profileImage,
          address: address,
          city: city,
          state: state,
          pincode: pincode,
          mobile_number: mobileNo,
          email: req.user.email,
          alternate_mobile: alternateMobile,
          driving_license_no: drivingLicenseNo,
          license_issue_date: licenseIssueDate,
          license_expiry_date: licenseExpiryDate,
          license_image: license,
          experience_years: experienceYears,
          aadhaar_number: aadhaarNumber,
          aadhaar_image: adharImage,
          pan_number: panNumber,
          pan_image: panCard,
          emergency_contact_name: emergencyContactName,
          emergency_contact_number: emergencyContactNumber,
        },
        {
          where: {
            user_id: req.user.id,
          },
        },
      );
    } else {
      await Driver.create({
        user_id: req.user.id,
        first_name: firstName,
        last_name: lastName,
        gender: gender,
        date_of_birth: dateOfBirth,
        profile_image: profileImage,
        address: address,
        city: city,
        state: state,
        pincode: pincode,
        driver_code: driverCode,
        mobile_number: mobileNo,
        email: req.user.email,
        alternate_mobile: alternateMobile,
        driving_license_no: drivingLicenseNo,
        license_issue_date: licenseIssueDate,
        license_expiry_date: licenseExpiryDate,
        license_image: license,
        experience_years: experienceYears,
        aadhaar_number: aadhaarNumber,
        aadhaar_image: adharImage,
        pan_number: panNumber,
        pan_image: panCard,
        emergency_contact_name: emergencyContactName,
        emergency_contact_number: emergencyContactNumber,
      });
    }
    res.send({ status: 200, message: "Successfully profile created!" });
  } catch (e) {
    res.send({ status: 404, message: e });
  }
};

exports.getProfile = async (req, res) => {
  try {
    const driver = await Driver.findOne({
      where: {
        user_id: req.user.id,
      },

      include: [
        {
          model: User,
          as: "user",
          attributes: {
            exclude: ["password_hash"],
          },
          include: [
            {
              model: Role,
              as: "roles",
            },
          ],
        },
      ],
    });

    if (!driver) {
      return res.status(404).json({
        status: 404,
        message: "Driver profile not found",
        data: [],
      });
    }

    res.status(200).json({
      status: 200,
      data: driver,
    });
  } catch (e) {
    console.log(e);

    res.status(500).json({
      status: 500,
      message: "Failed to get driver profile",
      data: [],
    });
  }
};

exports.dashboard = async (req, res) => {
  try {
    // 1. Validate that user_id exists on req
    if (!req.user.id) {
      return sendResponse(res, 401, "Unauthorized: User ID missing");
    }

    // 2. Fetch driver data with inclusions
    const response = await Driver.findOne({
      where: {
        user_id: req.user.id,
        status: "active",
      },
      include: [
        {
          model: User,
          as: "user",
          attributes: {
            exclude: ["password_hash"],
          },
        },
        {
          model: Vehicle,
          as: "vehicle",
          where: {
            status: "active",
          },
        },
      ],
    });

    // 3. Handle non-existent driver record
    if (!response) {
      return sendResponse(res, 404, "Driver record not found");
    }

    // 4. Return success response
    return sendResponse(res, 200, "Successfully fetched records!", response);
  } catch (error) {
    // 5. Handle unexpected server errors
    console.error("Dashboard Fetch Error:", error);
    return sendResponse(res, 500, "An internal server error occurred", error.message);
  }
};

exports.status = async (req, res) => {
  try {
    let { id } = req.params;

    if (id === "null") {
      // Verify user context exists
      if (!req.user?.id) {
        return res.status(401).json({ success: false, message: "Unauthorized user" });
      }

      // 2. Fallback to driver record using logged-in user's ID
      const driver = await Driver.findOne({ where: { user_id: req.user.id } });
      if (!driver) {
        return res.status(404).json({ success: false, message: "Driver record not found" });
      }
      id = driver.id;
    }

    // 1. Find the driver by primary key
    const driver = await Driver.findByPk(id);

    // 2. Handle missing record
    if (!driver) {
      return res.status(404).json({
        success: false,
        message: "Driver not found",
      });
    }

    // 3. Toggle the status (adjust property name if using driver.state)
    const newStatus = driver.status === "active" ? "inactive" : "active";

    // 4. Update using standard Sequelize syntax
    await Driver.update(
      { status: newStatus }, // Values to update
      { where: { id } }, // Query conditions
    );

    // 5. Send HTTP response back to client
    return res.status(200).json({
      success: true,
      message: `Driver status updated to ${newStatus}`,
      status: newStatus,
    });
  } catch (error) {
    console.error("Error toggling driver status:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }
};

exports.findRider = async (req, res) => {
  try {
    const { id } = req.params;
    const { to, from, latitude_to, longitude_to, latitude_from, longitude_from, fare, distance } =
      req.body;

    const rider = await Driver.findByPk(id, {
      include: [
        {
          model: User,
          as: "user",
          attributes: {
            exclude: ["password_hash"],
          },
        },
      ],
    });

    if (!rider) {
      return res.status(404).json({
        success: false,
        message: "Rider not found",
      });
    }

    if (!rider.user || !rider.user.device_token) {
      return res.status(400).json({
        success: false,
        message: "Driver device token is not registered for notifications",
      });
    }

    const message = {
      token: rider.user.device_token,
      notification: {
        title: "New Ride Request",
        body: "You have a new ride request. Please check!",
      },
      data: {
        type: "ride_request",
        riderId: String(id),
      },
      android: {
        priority: "high",
        notification: {
          channelId: "batohi_rides",
          sound: "default",
        },
      },
      apns: {
        payload: {
          aps: {
            sound: "default",
            contentAvailable: true,
          },
        },
      },
      webpush: {
        notification: {
          title: "New Ride Request",
          body: "You have a new ride request. Please check!",
          icon: DEFAULT_NOTIFICATION_ICON,
          requireInteraction: true,
        },
        fcmOptions: {
          link: "/",
        },
      },
    };

    const distanceInKm = calculateDistance(
      latitude_to,
      longitude_to,
      latitude_from,
      longitude_from,
      "km",
    );

    //const response = await getMessaging().send(message)
    const userId = req.user.id;
    const newBooking = await Booked.create({
      user_id: userId,
      to: to,
      from: from,
      latitude_to: latitude_to,
      longitude_to: longitude_to,
      latitude_from: latitude_from,
      longitude_from: longitude_from,
      fare: fare,
      distance: `${distanceInKm.toFixed(2)} km`,
      driver_id: rider.user_id || null,
      status: "pending", // explicit status initialization
    });
    const otp = generateOTP(6);

    await OTP.create({
      booked_id: newBooking.id,
      otp: otp,
    });

    return res.status(200).json({
      success: true,
      message: "Notification sent successfully",
      fcmResponse: "",
      data: newBooking,
    });
  } catch (error) {
    console.error("Find Rider Error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.listOfBookedUsers = async (req, res) => {
  try {
    // 1. Build where clause dynamically based on user type
    const whereCondition = {
      status: {
        [Op.in]: ["pending", "accepted", "confirmed"], // Matches records where status is pending OR accepted
      },
    };

    if (req.user.type === "DRIVER") {
      whereCondition.driver_id = req.user.id;
    } else {
      whereCondition.user_id = req.user.id;
    }

    // 2. Fetch pending bookings matching the user ID
    const response = await Booked.findAll({
      where: whereCondition,
      include: [
        {
          model: User,
          as: "rider",
          attributes: ["id", "username", "email", "mobile_no"],
        },
      ],
      order: [["created_at", "DESC"]], // Most recent requests first
    });

    return res.status(200).json({
      success: true,
      count: response.length,
      data: response,
    });
  } catch (error) {
    console.error("Error in listOfBookedUsers:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch pending ride requests.",
      error: error.message,
    });
  }
};

exports.acceptRide = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const driverId = req.user.id; // Assumes auth middleware sets req.user

    // 1. Find the pending booking assigned to this driver
    const booking = await Booked.findOne({
      where: {
        id: bookingId,
        driver_id: driverId,
        status: "pending",
      },
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Ride request not found or already processed.",
      });
    }

    // 2. Update status to accepted
    booking.status = "accepted";
    await booking.save();

    // 3. Record initial live tracking point on acceptance so map shows driver immediately
    try {
      const { LiveTracking } = require("../Models/index");
      const driverUser = await User.findByPk(driverId, {
        attributes: ["id", "latitude", "longitude"],
      });
      const initLat =
        req.body?.latitude !== undefined
          ? parseFloat(req.body.latitude)
          : driverUser?.latitude
            ? parseFloat(driverUser.latitude)
            : null;
      const initLng =
        req.body?.longitude !== undefined
          ? parseFloat(req.body.longitude)
          : driverUser?.longitude
            ? parseFloat(driverUser.longitude)
            : null;

      if (initLat !== null && initLng !== null) {
        await LiveTracking.create({
          booking_id: booking.id,
          driver_id: driverId,
          user_id: booking.user_id,
          current_latitude: initLat,
          current_longitude: initLng,
          pickup_status: "driver_assigned",
          is_active: true,
          recorded_at: new Date(),
        });
      }
    } catch (trackErr) {
      console.warn("Accept ride live tracking warning:", trackErr.message);
    }

    const rider = await User.findByPk(booking.user_id);
    if (rider && rider.device_token) {
      await sendPushNotification(rider.device_token, {
        title: "Ride Accepted! 🚗",
        body: "Your driver is on the way to pick you up.",
        icon: DEFAULT_NOTIFICATION_ICON,
        data: {
          booking_id: booking.id,
          status: "accepted",
        },
      });
    }

    return res.status(200).json({
      success: true,
      message: "Ride accepted successfully.",
      booking,
    });
  } catch (error) {
    console.error("Error in acceptRide:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to accept ride request.",
      error: error.message,
    });
  }
};

// REJECT RIDE REQUEST
exports.rejectRide = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const driverId = req.user.id;

    const booking = await Booked.findOne({
      where: {
        id: bookingId,
        driver_id: driverId,
        status: "pending",
      },
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Ride request not found or already processed.",
      });
    }

    // Update status to rejected
    booking.status = "rejected";
    await booking.save();
    const rider = await User.findByPk(booking.user_id);
    if (rider && rider.device_token) {
      await sendPushNotification(rider.device_token, {
        title: "Ride Request Declined ❌",
        body: "Your driver is unavailable. We are searching for another driver.",
        icon: DEFAULT_NOTIFICATION_ICON,
        data: {
          booking_id: booking.id,
          status: "rejected",
        },
      });
    }
    return res.status(200).json({
      success: true,
      message: "Ride request rejected.",
      booking,
    });
  } catch (error) {
    console.error("Error in rejectRide:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to reject ride request.",
      error: error.message,
    });
  }
};

exports.completeRide = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const driverId = req.user.id;

    const booking = await Booked.findOne({
      where: {
        id: bookingId,
        driver_id: driverId,
        status: { [Op.in]: ["confirmed", "started", "accepted"] },
      },
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Ride request not found or already processed.",
      });
    }

    // Update status to completed
    booking.status = "completed";
    await booking.save();

    // Deactivate live tracking while preserving historical route points
    try {
      const { LiveTracking } = require("../Models/index");
      const driverUser = await User.findByPk(driverId, {
        attributes: ["id", "latitude", "longitude"],
      });
      const finalLat =
        req.body?.latitude !== undefined
          ? parseFloat(req.body.latitude)
          : driverUser?.latitude
            ? parseFloat(driverUser.latitude)
            : booking.latitude_to
              ? parseFloat(booking.latitude_to)
              : null;
      const finalLng =
        req.body?.longitude !== undefined
          ? parseFloat(req.body.longitude)
          : driverUser?.longitude
            ? parseFloat(driverUser.longitude)
            : booking.longitude_to
              ? parseFloat(booking.longitude_to)
              : null;

      await LiveTracking.update(
        { is_active: false },
        { where: { booking_id: bookingId } },
      );

      if (finalLat !== null && finalLng !== null) {
        await LiveTracking.create({
          booking_id: booking.id,
          driver_id: driverId,
          user_id: booking.user_id,
          current_latitude: finalLat,
          current_longitude: finalLng,
          distance_remaining_km: 0,
          estimated_arrival_minutes: 0,
          pickup_status: "completed",
          is_active: false,
          recorded_at: new Date(),
        });
      }
    } catch (trackErr) {
      console.warn("Live tracking deactivate warning:", trackErr.message);
    }

    const rider = await User.findByPk(booking.user_id);
    if (rider && rider.device_token) {
      await sendPushNotification(rider.device_token, {
        title: "Ride successfully completed!",
        body: "Your ride is completed. thanks for visiting",
        icon: DEFAULT_NOTIFICATION_ICON,
        data: {
          booking_id: booking.id,
          status: "completed",
        },
      });
    }
    return res.status(200).json({
      success: true,
      message: "Ride request completed.",
      booking,
    });
  } catch (error) {
    console.error("Error in completedRide:", error);
    return res.status(500).json({
      success: false,
      message: "completed ride request.",
      error: error.message,
    });
  }
};

exports.cancelRide = async (req, res) => {
  try {
    const { bookingId } = req.params;
    const driverId = req.user.id;

    const booking = await Booked.findOne({
      where: {
        id: bookingId,
        [Op.or]: [{ driver_id: driverId }, { user_id: driverId }],
        status: { [Op.in]: ["pending", "accepted", "confirmed"] },
      },
    });

    if (!booking) {
      return res.status(404).json({
        success: false,
        message: "Ride request not found or already processed.",
      });
    }

    // Update status to rejected
    booking.status = "cancelled";
    await booking.save();
    const rider = await User.findByPk(booking.user_id);
    if (rider && rider.device_token) {
      await sendPushNotification(rider.device_token, {
        title: "Ride successfully cancelled!",
        body: "Your ride is completed. thanks for visiting",
        icon: DEFAULT_NOTIFICATION_ICON,
        data: {
          booking_id: booking.id,
          status: "cancelled",
        },
      });
    }
    return res.status(200).json({
      success: true,
      message: "Ride request cancelled.",
      booking,
    });
  } catch (error) {
    console.error("Error in cancelledRide:", error);
    return res.status(500).json({
      success: false,
      message: "cancelled ride request.",
      error: error.message,
    });
  }
};

exports.bookedStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const whereCondition = {
      id: Number(id), // Ensure ID is cast to a Number
    };

    // Conditionally check user type
    if (req.user && req.user.type === "DRIVER") {
      whereCondition.driver_id = req.user.id;
    } else if (req.user) {
      whereCondition.user_id = req.user.id;
    }

    const response = await Booked.findOne({
      where: whereCondition,
      include: [
        {
          model: User,
          as: "rider",
          attributes: ["id", "username", "email", "mobile_no", "latitude", "longitude"],
        },
        {
          model: OTP,
          as: "bookOtp", // Match the alias defined in Booked.hasOne / Booked.hasMany
          required: false, // Optional: prevents query failure if no OTP row exists yet
        },
        {
          model: User,
          as: "driver",
          attributes: ["id", "username", "email", "mobile_no", "latitude", "longitude"],
          include: [
            {
              model: Driver,
              as: "driver",
              required: false,
              where: { status: "active" },
              include: [
                {
                  model: Vehicle,
                  as: "vehicle",
                  required: false,
                  where: { status: "active" },
                },
              ],
            },
          ],
        },
      ],
    });
    if (!response) {
      console.log("No record found for condition:", whereCondition);
      return res.status(404).json({
        success: false,
        message: "Booking record not found or unauthorized access.",
      });
    }

    let latestTracking = null;
    let routeHistory = [];
    try {
      const { LiveTracking } = require("../Models/index");
      routeHistory = await LiveTracking.findAll({
        where: { booking_id: Number(id) },
        attributes: [
          "id",
          "current_latitude",
          "current_longitude",
          "heading",
          "speed",
          "distance_remaining_km",
          "estimated_arrival_minutes",
          "pickup_status",
          "is_active",
          "recorded_at",
        ],
        order: [
          ["recorded_at", "ASC"],
          ["id", "ASC"],
        ],
      });
      if (routeHistory.length > 0) {
        latestTracking = routeHistory[routeHistory.length - 1];
      }
    } catch (e) {}

    const driverLat = latestTracking
      ? parseFloat(latestTracking.current_latitude)
      : response.driver?.latitude
        ? parseFloat(response.driver.latitude)
        : null;
    const driverLng = latestTracking
      ? parseFloat(latestTracking.current_longitude)
      : response.driver?.longitude
        ? parseFloat(response.driver.longitude)
        : null;

    return res.status(200).json({
      success: true,
      data: {
        ...response.toJSON(),
        liveTracking: latestTracking,
        current_location: {
          latitude: driverLat,
          longitude: driverLng,
          heading: latestTracking?.heading ?? null,
          speed: latestTracking?.speed ?? null,
          recorded_at: latestTracking?.recorded_at ?? null,
        },
        route_history: routeHistory,
      },
    });
  } catch (error) {
    console.error("Error in bookedStatus:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch booking status.",
      error: error.message,
    });
  }
};

exports.booked = async (req, res) => {
  try {
    const userId = req.user.id;
    const userType = req.user.type;

    // 1. Correctly isolate queries based on role
    let whereCondition = {};
    if (userType === "DRIVER") {
      whereCondition = { driver_id: userId };
    } else {
      whereCondition = { user_id: userId };
    }

    const response = await Booked.findAll({
      where: whereCondition,
      include: [
        {
          model: User,
          as: "rider",
          attributes: ["id", "username", "email", "mobile_no", "latitude", "longitude"],
        },
        {
          model: User,
          as: "driver",
          attributes: ["id", "username", "email", "mobile_no", "latitude", "longitude"],
          include: [
            {
              model: Driver,
              as: "driver",
              // required: false prevents INNER JOIN from excluding historical/cancelled rides
              required: false,
              where: { status: "active" },
              include: [
                {
                  model: Vehicle,
                  as: "vehicle",
                  required: false,
                  where: { status: "active" },
                },
              ],
            },
          ],
        },
      ],
      // Fix Sequelize syntax for ordering
      order: [["id", "DESC"]],
    });

    // 2. Handle empty results safely (findAll returns an array [])
    if (!response || response.length === 0) {
      return res.status(200).json({
        success: true,
        data: [],
        message: "No booking records found.",
      });
    }

    return res.status(200).json({
      success: true,
      data: response,
    });
  } catch (error) {
    console.error("Error in booked controller:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to fetch booking status.",
      error: error.message,
    });
  }
};

exports.startRide = async (req, res) => {
  try {
    const { booking_id, otp } = req.body;

    // 1. Verify OTP with await
    const otpRecord = await OTP.findOne({
      where: {
        booked_id: booking_id,
        otp: otp,
      },
    });

    if (!otpRecord) {
      return res.status(400).json({
        success: false,
        message: "Invalid OTP or Booking ID",
      });
    }

    // 2. Fetch booking to get user_id for live tracking
    const booking = await Booked.findByPk(booking_id);

    // 3. Update booking status using the correct booking_id
    const [updatedRows] = await Booked.update(
      { status: "confirmed" },
      {
        where: {
          id: booking_id,
        },
      },
    );

    if (updatedRows === 0) {
      return res.status(404).json({
        success: false,
        message: "Booking record not found",
      });
    }

    // 4. Create initial live tracking record using body coords, driver's latest User coords, or pickup coords
    try {
      const { LiveTracking } = require("../Models/index");
      const driverUser = await User.findByPk(req.user.id, {
        attributes: ["id", "latitude", "longitude"],
      });
      const startLat =
        req.body?.latitude !== undefined
          ? parseFloat(req.body.latitude)
          : driverUser?.latitude
            ? parseFloat(driverUser.latitude)
            : booking?.latitude_from
              ? parseFloat(booking.latitude_from)
              : null;
      const startLng =
        req.body?.longitude !== undefined
          ? parseFloat(req.body.longitude)
          : driverUser?.longitude
            ? parseFloat(driverUser.longitude)
            : booking?.longitude_from
              ? parseFloat(booking.longitude_from)
              : null;

      if (startLat !== null && startLng !== null) {
        await LiveTracking.create({
          booking_id: booking_id,
          driver_id: req.user.id,
          user_id: booking ? booking.user_id : null,
          current_latitude: startLat,
          current_longitude: startLng,
          pickup_status: "pickup_confirmed",
          is_active: true,
          recorded_at: new Date(),
        });
      }
    } catch (trackErr) {
      console.warn("Live tracking init warning:", trackErr.message);
    }

    return res.status(200).json({
      success: true,
      message: "Ride started successfully",
      data: {
        booking_id,
        status: "started",
      },
    });
  } catch (error) {
    console.error("Error starting ride:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error while starting ride",
      error: error.message,
    });
  }
};

exports.bothLocation = async (req, res) => {
  try {
    const { booking_id } = req.query;
    const whereCondition = {
      status: { [Op.in]: ["accepted", "confirmed"] },
      [Op.or]: [{ driver_id: req.user.id }, { user_id: req.user.id }],
      ...(booking_id ? { id: Number(booking_id) } : {}),
    };

    const response = await Booked.findOne({
      where: whereCondition,
      order: [["id", "DESC"]],
      include: [
        {
          model: User,
          as: "rider",
          attributes: ["id", "latitude", "longitude"],
        },
        {
          model: User,
          as: "driver",
          attributes: ["id", "latitude", "longitude"],
        },
      ],
    });

    if (!response) {
      return res.status(404).json({
        success: false,
        message: "Booking not found or unauthorized access.",
      });
    }

    let routeHistory = [];
    let latestTracking = null;
    try {
      const { LiveTracking } = require("../Models/index");
      routeHistory = await LiveTracking.findAll({
        where: { booking_id: response.id },
        attributes: [
          "id",
          "current_latitude",
          "current_longitude",
          "heading",
          "speed",
          "pickup_status",
          "recorded_at",
        ],
        order: [
          ["recorded_at", "ASC"],
          ["id", "ASC"],
        ],
      });
      if (routeHistory.length > 0) {
        latestTracking = routeHistory[routeHistory.length - 1];
      }
    } catch (e) {}

    return res.status(200).json({
      success: true,
      data: {
        ...response.toJSON(),
        liveTracking: latestTracking,
        route_history: routeHistory,
      },
    });
  } catch (error) {
    console.error("Error fetching location data:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

/**
 * Calculates the distance between two coordinates using the Haversine formula.
 * @param {number} lat1 - Latitude of point 1
 * @param {number} lon1 - Longitude of point 1
 * @param {number} lat2 - Latitude of point 2
 * @param {number} lon2 - Longitude of point 2
 * @param {string} unit - 'km' (default), 'm' (meters), or 'miles'
 * @returns {number} Distance in chosen unit
 */
function calculateDistance(lat1, lon1, lat2, lon2, unit = "km") {
  const EARTH_RADIUS_KM = 6371; // Earth's mean radius in kilometers

  // Convert degrees to radians
  const toRadians = (degree) => (degree * Math.PI) / 180;

  const dLat = toRadians(lat2 - lat1);
  const dLon = toRadians(lon2 - lon1);

  const radLat1 = toRadians(lat1);
  const radLat2 = toRadians(lat2);

  // Haversine formula
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(radLat1) * Math.cos(radLat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distanceKm = EARTH_RADIUS_KM * c;

  // Convert output unit
  if (unit === "m") return distanceKm * 1000;
  if (unit === "miles") return distanceKm * 0.621371;
  return distanceKm; // Default: km
}

exports.getDriverStatus = async (req, res) => {
  try {
    const driverId = req.user.id;

    const driver = await Driver.findOne({
      where: { user_id: driverId },
    });

    if (!driver) {
      return res.status(404).json({ success: false, message: "Driver not found" });
    }

    const subscriptions = await DriverSubscription.findOne({
      where: {
        driver_id: req.user.id,
        status: "active",
        end_date: {
          [Op.gt]: new Date(),
        },
      },
      include: [
        {
          model: SubscriptionPlan,
          as: "subscriptionplan",
        },
      ],
      order: [["end_date", "DESC"]],
    });

    const trials = await DriverSubscription.findAll({
      where: {
        driver_id: req.user.id, // or driverId
      },
      attributes: ["id"], // Selects only ds.id
      include: [
        {
          model: SubscriptionPlan,
          as: "subscriptionplan",
          where: {
            is_free_trial: true,
          },
          attributes: [],
        },
      ],
    });
    // With type: QueryTypes.SELECT, subscriptions is an array directly
    const activeSub = subscriptions || null;

    res.json({
      success: true,
      data: {
        vehicleCategory: driver.vehicleCategory || driver.vehicle_category,
        isVerified: Boolean(driver.isVerified ?? driver.is_verified),
        isProfileCompleted: Boolean(driver.isProfileCompleted ?? driver.is_profile_completed),
        isSubscribed: !!activeSub,
        isFreeTrialAvailable: trials.length === 0,
        canTakeRides: Boolean(driver.isVerified ?? driver.is_verified) && !!activeSub,
        activePlan: activeSub
          ? {
              id: activeSub.plan_id,
              title: activeSub.title,
              startDate: activeSub.start_date,
              endDate: activeSub.end_date,
            }
          : null,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
// Validate Coupon
exports.validateCoupon = async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) return res.status(400).json({ success: false, message: "Coupon code required" });

    const [coupons] = await db.query("SELECT * FROM coupons WHERE code = ? AND is_active = TRUE", [
      code.toUpperCase(),
    ]);

    if (coupons.length === 0) {
      return res.status(400).json({ success: false, message: "Invalid coupon code" });
    }

    res.json({
      success: true,
      discountAmount: parseFloat(coupons[0].discount_amount),
      message: `Coupon applied! ₹${coupons[0].discount_amount} discount granted.`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Activate Free Trial
exports.claimFreeTrial = async (req, res) => {
  try {
    const userId = req.user.id; // User ID from auth token
    const { vehicleCategory = "bike" } = req.body;

    // 1. Find the Driver record associated with this User ID
    const driver = await Driver.findOne({
      where: { user_id: userId },
    });

    if (!driver) {
      return res.status(404).json({
        success: false,
        message: "Driver profile not found for this user",
      });
    }

    const driverId = driver.id;

    // 2. Check existing subscription for free trial status or expiration
    const existingSubscription = await DriverSubscription.findOne({
      where: { driverId: driverId },
    });

    if (existingSubscription) {
      const now = new Date();
      const expiryDate = new Date(existingSubscription.endDate);

      // Check if current or previous subscription has expired
      if (now > expiryDate || existingSubscription.status === "expired") {
        // Update status to expired if not updated already
        if (existingSubscription.status !== "expired") {
          await existingSubscription.update({ status: "expired" });
        }

        return res.status(400).json({
          success: false,
          message: "Your trial plan has expired",
        });
      }

      // Check if driver already has an active subscription
      if (existingSubscription.status === "active") {
        return res.status(400).json({
          success: false,
          message: "You already have an active subscription or trial",
        });
      }
    }

    // 3. Fetch the free trial plan
    const plan = await SubscriptionPlan.findOne({
      where: {
        vehicle_category: vehicleCategory,
        is_free_trial: true,
        is_active: true,
      },
    });

    if (!plan) {
      return res.status(400).json({
        success: false,
        message: "No free trial plan available for this vehicle category",
      });
    }

    // 4. Calculate dates
    const startDate = new Date();
    const endDate = new Date();
    endDate.setDate(endDate.getDate() + (plan.totalDays || 30));

    // 5. Create DriverSubscription using valid driverId
    const subscription = await DriverSubscription.create({
      driverId: driverId,
      planId: plan.id,
      startDate: startDate,
      endDate: endDate,
      status: "active",
    });

    // 6. Update driver vehicle category preference
    await driver.update({ vehicleCategory: vehicleCategory });

    return res.status(200).json({
      success: true,
      message: "Free trial activated successfully",
      subscription: {
        id: subscription.id,
        title: plan.name,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
      },
    });
  } catch (error) {
    console.error("Error claiming free trial:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
// Activate Paid Subscription & Log Transaction
exports.activateSubscription = async (req, res) => {
  try {
    const {
      planId,
      vehicleCategory = "bike",
      paymentMethod = "UPI",
      transactionId = null,
      isFreeTrial = false,
    } = req.body;

    const userId = req.user.id;

    // 1. Fetch Driver Profile
    const driver = await Driver.findOne({ where: { user_id: userId } });
    if (!driver) {
      return res.status(404).json({
        success: false,
        message: "Driver profile not found",
      });
    }

    // 2. Flexible Plan Lookup
    let plan = null;

    if (planId) {
      // Try searching by Primary Key / string ID first
      plan = await SubscriptionPlan.findOne({
        where: { id: planId, is_active: true },
      });

      // If not found by exact string ID, fallback to searching by matching vehicleCategory & cycle
      if (!plan) {
        // Extracts duration cycle e.g. "bike_1m" -> "1_month", "bike_3m" -> "3_months"
        const cycleMap = {
          "1m": "1_month",
          "3m": "3_months",
          "6m": "6_months",
          "1y": "1_year",
        };
        const planKey = planId.split("_")[1]; // extracts '1m'
        const cycle = cycleMap[planKey] || "1_month";

        plan = await SubscriptionPlan.findOne({
          where: {
            vehicle_category: vehicleCategory.toLowerCase(),
            cycle: cycle,
            is_active: true,
          },
        });
      }
    } else if (isFreeTrial) {
      plan = await SubscriptionPlan.findOne({
        where: {
          vehicle_category: vehicleCategory.toLowerCase(),
          is_free_trial: true,
          is_active: true,
        },
      });
    }

    if (!plan) {
      return res.status(404).json({
        success: false,
        message: `Subscription plan '${planId}' not found or is inactive in database`,
      });
    }

    // 3. Calculate Expiry Dates
    const totalDays = plan.totalDays || plan.total_days || 30;
    const startDate = new Date();
    const endDate = new Date();
    endDate.setDate(startDate.getDate() + totalDays);

    const generatedTxnId =
      transactionId ||
      (isFreeTrial
        ? `TRIAL-${Date.now().toString().slice(-6)}`
        : `TXN-BAT-${Date.now().toString().slice(-8)}`);

    // 4. Create Active Driver Subscription Record
    const subscription = await DriverSubscription.create({
      driverId: driver.id,
      planId: plan.id,
      vehicleCategory,
      title: plan.name || plan.title,
      price: isFreeTrial ? 0.0 : plan.price || 0.0,
      cycle: plan.cycle || "1_month",
      durationLabel: plan.durationLabel || plan.duration_label || "1 Month",
      baseMonths: plan.baseMonths || plan.base_months || 1,
      bonusDays: plan.bonusDays || plan.bonus_days || 0,
      bonusLabel: plan.bonusLabel || plan.bonus_label || null,
      totalDays,
      isFreeTrial,
      startDate,
      endDate,
      status: "active",
      transactionId: generatedTxnId,
      paymentMethod: isFreeTrial ? "Free Trial Offer" : paymentMethod,
    });

    await driver.update({ vehicleCategory });

    return res.status(200).json({
      success: true,
      message: "Subscription activated successfully.",
      subscription: {
        id: subscription.id,
        status: subscription.status,
        vehicleCategory: subscription.vehicleCategory,
        planId: subscription.planId,
        planName: subscription.title,
        price: subscription.price,
        cycle: subscription.cycle,
        durationLabel: subscription.durationLabel,
        bonusLabel: subscription.bonusLabel,
        isFreeTrial: subscription.isFreeTrial,
        startDate: subscription.startDate.toISOString(),
        expiryDate: subscription.endDate.toISOString(),
        transactionId: subscription.transactionId,
        paymentMethod: subscription.paymentMethod,
      },
    });
  } catch (error) {
    console.error("Error activating subscription:", error);
    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

exports.updateVerificationStatus = async (req, res) => {
  try {
    const driverId = req.body?.driverId || req.query?.driverId || req.user?.id;
    const { status, remarks } = req.body;
    const isVerified = status === "verified";
    const verificationStatus = isVerified
      ? "verified"
      : status === "rejected"
        ? "rejected"
        : "pending";

    await Driver.update(
      {
        isVerified: isVerified,
        verification_status: verificationStatus,
      },
      {
        where: {
          [Op.or]: [{ user_id: driverId }, { id: driverId }],
        },
      },
    );

    res.json({
      success: true,
      message: `Driver status successfully updated to ${status}.`,
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getPlansByCategory = async (req, res) => {
  try {
    const category = (req.query.category || "bike").toLowerCase();

    // Query plans matching vehicle_category
    const plans = await SubscriptionPlan.findAll({
      where: {
        vehicle_category: category,
        is_active: true,
      },
      order: [
        ["is_free_trial", "DESC"],
        ["price", "ASC"],
      ],
    });

    // Output mapped directly with string IDs
    const formattedPlans = plans.map((plan) => ({
      id: String(plan.id), // e.g., 'bike_free_trial', 'bike_monthly'
      name: plan.name,
      cycle: plan.cycle,
      durationLabel: plan.durationLabel || plan.duration_label,
      price: Number(plan.price),
      totalDays: plan.totalDays || plan.total_days,
      isFreeTrial: Boolean(plan.isFreeTrial ?? plan.is_free_trial),
    }));

    return res.status(200).json({
      success: true,
      category,
      plans: formattedPlans,
    });
  } catch (error) {
    console.error("Error fetching plans:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to retrieve subscription plans",
      error: error.message,
    });
  }
};

exports.getActivePlan = async (req, res) => {
  try {
    const userId = req.user.id;

    // 1. Find driver by authenticated user ID
    const driver = await Driver.findOne({
      where: { user_id: userId },
    });

    if (!driver) {
      return res.status(404).json({
        success: false,
        isSubscribed: false,
        message: "Driver profile not found",
      });
    }

    // 2. Query for active subscription where end_date > current time
    const activeSub = await DriverSubscription.findOne({
      where: {
        driverId: driver.id,
        status: "active",
        endDate: {
          [Op.gt]: new Date(), // Ensures subscription is still valid
        },
      },
      include: [
        {
          model: SubscriptionPlan,
          as: "subscriptionplan", // Adjust alias if defined differently in your association
        },
      ],
      order: [["endDate", "DESC"]],
    });

    // 3. Return status boolean and active plan details
    if (!activeSub) {
      return res.status(200).json({
        success: true,
        isSubscribed: false,
        activePlan: null,
      });
    }

    return res.status(200).json({
      success: true,
      isSubscribed: true,
      activePlan: {
        id: activeSub.planId,
        title: activeSub.subscriptionplan?.name,
        startDate: activeSub.startDate,
        endDate: activeSub.endDate,
        status: activeSub.status,
        isFreeTrial: activeSub.subscriptionplan?.isFreeTrial,
      },
    });
  } catch (error) {
    console.error("Error fetching active plan:", error);
    return res.status(500).json({
      success: false,
      isSubscribed: false,
      message: "Failed to retrieve active plan",
      error: error.message,
    });
  }
};

exports.completeProfile = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: User ID missing",
      });
    }

    let driver = await Driver.findOne({
      where: {
        [Op.or]: [{ user_id: userId }, { id: userId }],
      },
    });

    if (!driver) {
      const user = await User.findByPk(userId);
      if (user) {
        driver = await Driver.create({
          user_id: user.id,
          driver_code: `BTD-${user.id}`,
          first_name: user.username || "Driver",
          last_name: "",
          gender: "male",
          date_of_birth: "1990-01-01",
          profile_image: "",
          mobile_number: user.mobile_no || "0000000000",
          email: user.email || "",
          address: "N/A",
          city: "N/A",
          state: "N/A",
          country: "India",
          pincode: "000000",
          driving_license_no: `DL-${user.id}-${Date.now().toString().slice(-4)}`,
          license_issue_date: new Date().toISOString().split("T")[0],
          license_expiry_date: "2035-01-01",
          license_image: "",
          experience_years: 1,
          aadhaar_number: `AAD-${user.id}-${Date.now().toString().slice(-4)}`,
          aadhaar_image: "",
          emergency_contact_name: "N/A",
          emergency_contact_number: "0000000000",
          status: "active",
          verification_status: "pending",
          isProfileCompleted: true,
        });
      } else {
        return res.status(404).json({
          success: false,
          message: "Driver profile not found.",
        });
      }
    }

    // Process any uploaded files if sent as multipart
    const userType = req.user?.type || "DRIVER";
    const files = req.files || [];
    const getFile = (name) => {
      if (Array.isArray(files)) {
        return files.find((f) => f.fieldname === name);
      }
      return req.files?.[name]?.[0];
    };

    const profileImage = getFile("profileImage") || getFile("profile");
    const adharImage = getFile("adharImage") || getFile("aadhaarImage") || getFile("aadhaar");
    const panCard = getFile("panCard") || getFile("panImage") || getFile("pan");
    const license = getFile("licenseImage") || getFile("license");

    const updateData = {
      isProfileCompleted: true,
    };

    if (profileImage) {
      updateData.profile_image = `/images/${userType}/${userId}/profile/${profileImage.filename}`;
    }
    if (adharImage) {
      updateData.aadhaar_image = `/images/${userType}/${userId}/adharCard/${adharImage.filename}`;
    }
    if (panCard) {
      updateData.pan_image = `/images/${userType}/${userId}/panCard/${panCard.filename}`;
    }
    if (license) {
      updateData.license_image = `/images/${userType}/${userId}/licenseImage/${license.filename}`;
    }

    // Process body fields if provided
    const body = req.body || {};
    const selectedCategory = body.category || body.vehicleCategory || body.vehicle_category;
    if (selectedCategory && ["bike", "auto", "cab"].includes(selectedCategory.toLowerCase())) {
      updateData.vehicleCategory = selectedCategory.toLowerCase();
    }

    if (body.firstName || body.first_name)
      updateData.first_name = body.firstName || body.first_name;
    if (body.lastName || body.last_name) updateData.last_name = body.lastName || body.last_name;
    if (body.gender) updateData.gender = body.gender.toLowerCase();
    if (body.dateOfBirth || body.date_of_birth)
      updateData.date_of_birth = body.dateOfBirth || body.date_of_birth;
    if (body.address) updateData.address = body.address;
    if (body.city) updateData.city = body.city;
    if (body.state) updateData.state = body.state;
    if (body.pincode) updateData.pincode = body.pincode;
    if (body.mobileNo || body.mobile_number)
      updateData.mobile_number = body.mobileNo || body.mobile_number;
    if (body.alternateMobile || body.alternate_mobile)
      updateData.alternate_mobile = body.alternateMobile || body.alternate_mobile;
    if (body.drivingLicenseNo || body.driving_license_no)
      updateData.driving_license_no = body.drivingLicenseNo || body.driving_license_no;
    if (body.licenseIssueDate || body.license_issue_date)
      updateData.license_issue_date = body.licenseIssueDate || body.license_issue_date;
    if (body.licenseExpiryDate || body.license_expiry_date)
      updateData.license_expiry_date = body.licenseExpiryDate || body.license_expiry_date;
    if (body.aadhaarNumber || body.aadhaar_number)
      updateData.aadhaar_number = body.aadhaarNumber || body.aadhaar_number;
    if (body.panNumber || body.pan_number)
      updateData.pan_number = body.panNumber || body.pan_number;
    if (body.experienceYears || body.experience_years)
      updateData.experience_years = Number(body.experienceYears || body.experience_years);
    if (body.emergencyContactName || body.emergency_contact_name)
      updateData.emergency_contact_name = body.emergencyContactName || body.emergency_contact_name;
    if (body.emergencyContactNumber || body.emergency_contact_number)
      updateData.emergency_contact_number =
        body.emergencyContactNumber || body.emergency_contact_number;

    await driver.update(updateData);

    return res.status(200).json({
      success: true,
      status: 200,
      message: "Profile marked as completed successfully.",
      data: driver,
    });
  } catch (error) {
    console.error("Error completing profile:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.updateVehicleCategory = async (req, res) => {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized: User ID missing",
      });
    }

    const category = req.body?.category || req.body?.vehicleCategory || req.body?.vehicle_category;
    if (!category) {
      return res.status(400).json({
        success: false,
        message: "Category is required.",
      });
    }

    const normalizedCategory = category.toLowerCase();
    if (!["bike", "auto", "cab"].includes(normalizedCategory)) {
      return res.status(400).json({
        success: false,
        message: "Invalid vehicle category. Allowed: bike, auto, cab",
      });
    }

    let driver = await Driver.findOne({
      where: {
        [Op.or]: [{ user_id: userId }, { id: userId }],
      },
    });

    if (!driver) {
      return res.status(404).json({
        success: false,
        message: "Driver not found",
      });
    }

    await driver.update({ vehicleCategory: normalizedCategory });

    return res.status(200).json({
      success: true,
      status: 200,
      message: "Category updated successfully.",
      data: {
        id: driver.id,
        userId: driver.user_id,
        vehicleCategory: normalizedCategory,
      },
    });
  } catch (error) {
    console.error("Error updating vehicle category:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
      error: error.message,
    });
  }
};

exports.createCheckoutSession = async (req, res) => {
  try {
    const { amount, priceId = 100, planId = 10, vehicleCategory = "bike" } = req.body;
    const userId = req.user?.id || req.body.userId;
    const userEmail = req.user?.email || req.body.email;

    // 1. Sanitize base URL
    let baseUrl = process.env.FRONTEND_URL || "http://localhost:3000";
    if (!/^https?:\/\//i.test(baseUrl)) {
      baseUrl = `https://${baseUrl}`;
    }

    // 2. Validate amount (must be an integer in smallest currency unit, e.g., cents/paise)
    const numericAmount = Number(amount);
    if (!numericAmount || isNaN(numericAmount)) {
      return res.status(400).json({
        success: false,
        message: "A valid numeric amount is required.",
      });
    }

    const metadata = {
      userId: String(userId || ""),
      planId: String(planId || ""),
      vehicleCategory: String(vehicleCategory || ""),
    };

    // 3. Create Checkout Session with dynamic price_data
    const session = await stripe.checkout.sessions.create({
      payment_method_types: ["card"],
      mode: "subscription",
      line_items: [
        {
          price_data: {
            currency: "usd", // Change to your currency code (e.g. 'inr', 'eur')
            product_data: {
              name: `Driver Subscription Plan ${planId || ""}`,
            },
            unit_amount: numericAmount, // Amount in cents (e.g., 1000 = $10.00)
            recurring: {
              interval: "month", // Options: 'day', 'week', 'month', 'year'
            },
          },
          quantity: 1,
        },
      ],
      customer_email: userEmail,
      metadata: metadata,
      subscription_data: {
        metadata: metadata,
      },
      success_url: `${baseUrl}/subscription/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${baseUrl}/subscription/cancel`,
    });

    return res.status(200).json({
      success: true,
      id: session.id,
      url: session.url,
    });
  } catch (error) {
    console.error("Error creating Stripe checkout session:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to create Stripe checkout session",
      error: error.message,
    });
  }
};

exports.updateDriverLocation = async (req, res) => {
  try {
    const driverId = req.user.id;
    const { latitude, longitude, booking_id, heading, speed, accuracy } = req.body;

    if (!latitude || !longitude) {
      return res
        .status(400)
        .json({ success: false, message: "latitude and longitude are required" });
    }

    const parsedLat = parseFloat(latitude);
    const parsedLng = parseFloat(longitude);

    // Update driver's current coordinates in Users table
    await User.update(
      { latitude: parsedLat, longitude: parsedLng, last_located_at: new Date() },
      { where: { id: driverId } },
    );

    // If booking_id provided, insert a live tracking record
    if (booking_id) {
      const { LiveTracking, Booked } = require("../Models/index");
      const activeBooking = await Booked.findOne({
        where: {
          id: booking_id,
          driver_id: driverId,
          status: { [Op.in]: ["started", "confirmed", "accepted"] },
        },
      });
      if (activeBooking) {
        // Calculate remaining distance to destination
        let remainingKm = null;
        let etaMinutes = null;
        if (activeBooking.latitude_to && activeBooking.longitude_to) {
          const R = 6371;
          const dLat = ((parseFloat(activeBooking.latitude_to) - parsedLat) * Math.PI) / 180;
          const dLon = ((parseFloat(activeBooking.longitude_to) - parsedLng) * Math.PI) / 180;
          const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos((parsedLat * Math.PI) / 180) *
              Math.cos((parseFloat(activeBooking.latitude_to) * Math.PI) / 180) *
              Math.sin(dLon / 2) *
              Math.sin(dLon / 2);
          remainingKm = parseFloat((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
          etaMinutes = Math.max(1, Math.ceil((remainingKm / 30) * 60));
        }

        await LiveTracking.create({
          booking_id: activeBooking.id,
          driver_id: driverId,
          user_id: activeBooking.user_id,
          current_latitude: parsedLat,
          current_longitude: parsedLng,
          heading: heading ? parseFloat(heading) : null,
          speed: speed ? parseFloat(speed) : null,
          accuracy: accuracy ? parseFloat(accuracy) : null,
          distance_remaining_km: remainingKm,
          estimated_arrival_minutes: etaMinutes,
          pickup_status: "in_transit",
          is_active: true,
          recorded_at: new Date(),
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: "Location updated successfully",
      data: { latitude: parsedLat, longitude: parsedLng },
    });
  } catch (error) {
    console.error("Error updating driver location:", error);
    return res
      .status(500)
      .json({ success: false, message: "Failed to update location", error: error.message });
  }
};
